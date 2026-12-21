// Escritório › DDA (/escritorio/dda, 2026-12-21; Manuscript 03_APLICACAO_WEB/25_ESCRITORIO.md e 02_APIS_FUNCTIONS/10_APIS_POR_AREA.md#api-do-escritório).
// O retrato do DDA fica num arquivo só no Cloud Storage, escritorio/dda.json (o anterior em escritorio/dda-anterior.json), que só
// as Functions leem e gravam (storage.rules nega tudo fora das regras próprias), no molde do retrato de Compras:
// - escritorioApi (HTTP, robôs): a chave `X-Escritorio-Chave: escr_...` de uma pessoa da área Escritório; GET /eu, GET /dda (o que
//   está guardado, sem os dados) e PUT /dda (troca o retrato, só chave de quem edita a área; conferido antes de gravar).
// - escritorioDda (callable, a tela): devolve o retrato a quem edita a área Escritório (quem só vê o Controle não vê os boletos).
// O Admin SDK não passa pelas Rules: a área é conferida aqui.
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { getStorage } from 'firebase-admin/storage';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { dataLocal } from './fridayMondayConverter.js';
import { DdaInvalido, TAMANHO_MAXIMO_DDA, conferirDda, formatoChaveEscritorio, hashChaveEscritorio, pessoaDaChaveEscritorio, type ResumoDda } from './escritorioDominio.js';

const REGIAO = 'southamerica-east1';
export const CAMINHO_DDA = 'escritorio/dda.json';
export const CAMINHO_DDA_ANTERIOR = 'escritorio/dda-anterior.json';

type Pessoa = { uid: string; nome: string; adm2: boolean };
type Guardado = { tamanho: number; enviadoEm: string; enviadoPor: string; geradoEm: string; empresas: number; boletos: number };

class Recusa extends Error {
  constructor(readonly status: number, mensagem: string) { super(mensagem); }
}

const arquivo = (caminho: string) => getStorage().bucket().file(caminho);

/** O que está guardado (metadados do arquivo), ou null sem retrato. */
async function guardado(): Promise<Guardado | null> {
  const [existe] = await arquivo(CAMINHO_DDA).exists();
  if (!existe) return null;
  const [meta] = await arquivo(CAMINHO_DDA).getMetadata();
  const m = (meta.metadata ?? {}) as Record<string, string>;
  return {
    tamanho: Number(meta.size ?? 0), enviadoEm: m.enviadoEm ?? '', enviadoPor: m.enviadoPor ?? '', geradoEm: m.geradoEm ?? '',
    empresas: Number(m.empresas ?? 0), boletos: Number(m.boletos ?? 0),
  };
}

/** Pessoa da chave do cabeçalho; sem chave válida, 401 sem detalhes. Marca o último uso no máximo uma vez por hora. */
async function pessoaDoPedido(chave: unknown): Promise<{ pessoa: Pessoa; chaveId: string; edita: boolean }> {
  if (!formatoChaveEscritorio(chave)) throw new Recusa(401, 'Não autorizado.');
  const hash = hashChaveEscritorio(chave);
  const ref = db.collection('escritorio-chaves-api').doc(hash);
  const registro = (await ref.get()).data();
  const funcionario = registro?.uid ? (await db.collection('funcionarios').doc(String(registro.uid)).get()).data() : undefined;
  const pessoa = pessoaDaChaveEscritorio(registro, funcionario);
  if (!pessoa) throw new Recusa(401, 'Não autorizado.');
  const agora = dataLocal();
  if (String(registro!.ultimo_uso ?? '').slice(0, 13) !== agora.slice(0, 13)) await ref.update({ ultimo_uso: agora }).catch(() => undefined);
  return { pessoa, chaveId: hash.slice(0, 12), edita: editaArea(funcionario, 'escritorio') };
}

/** O corpo do PUT: o JSON já lido pelo Express ou o texto cru (robô que não manda Content-Type: application/json). */
function corpoDoDda(body: unknown, rawBody: Buffer | undefined): unknown {
  if (rawBody && rawBody.length > TAMANHO_MAXIMO_DDA) throw new Recusa(413, `O retrato passa de ${TAMANHO_MAXIMO_DDA / 1024 / 1024} MB.`);
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) return body;
  try { return JSON.parse((rawBody ?? Buffer.alloc(0)).toString('utf8')); } catch { throw new Recusa(400, 'O corpo precisa ser o retrato do DDA em JSON.'); }
}

/** PUT /dda: confere, guarda o atual como anterior e grava o novo. */
async function trocarDda(retrato: unknown, pessoa: Pessoa): Promise<{ ok: true; retrato: ResumoDda; tamanho: number }> {
  const resumo = conferirDda(retrato);
  const conteudo = Buffer.from(JSON.stringify(retrato), 'utf8');
  const atual = arquivo(CAMINHO_DDA);
  const [existe] = await atual.exists();
  if (existe) await atual.copy(arquivo(CAMINHO_DDA_ANTERIOR));
  await atual.save(conteudo, {
    resumable: false, contentType: 'application/json; charset=utf-8',
    metadata: {
      cacheControl: 'no-store',
      metadata: {
        enviadoEm: dataLocal(), enviadoPor: `${pessoa.nome} (${pessoa.uid})`.slice(0, 200), geradoEm: resumo.geradoEm,
        empresas: String(resumo.empresas), boletos: String(resumo.boletos),
      },
    },
  });
  return { ok: true, retrato: resumo, tamanho: conteudo.length };
}

const statusDoErro = (e: unknown) => (e instanceof Recusa ? e.status : e instanceof DdaInvalido ? 400 : 500);

export const escritorioApi = onRequest({ region: REGIAO, timeoutSeconds: 60, memory: '256MiB', maxInstances: 2, invoker: 'public' }, async (req, res) => {
  try {
    const rota = req.path.split('/').filter(Boolean).join('/');
    const ehPut = req.method === 'PUT' && rota === 'dda';
    if (req.method !== 'GET' && !ehPut) throw new Recusa(405, 'Use GET (consulta); só PUT /dda grava.');
    const { pessoa, chaveId, edita } = await pessoaDoPedido(req.get('x-escritorio-chave'));
    if (ehPut) {
      if (!edita) throw new Recusa(403, 'A chave precisa ser de quem edita a área Escritório.');
      const resultado = await trocarDda(corpoDoDda(req.body, req.rawBody), pessoa);
      logger.info('escritorio-api: DDA trocado', { uid: pessoa.uid, chave: chaveId, ...resultado.retrato, tamanho: resultado.tamanho });
      res.status(200).json(resultado);
      return;
    }
    logger.info('escritorio-api', { uid: pessoa.uid, chave: chaveId, metodo: req.method, rota: req.path });
    if (rota === 'eu') { res.status(200).json({ uid: pessoa.uid, nome: pessoa.nome, adm2: pessoa.adm2, edita }); return; }
    if (rota === 'dda') { res.status(200).json({ ok: true, guardado: await guardado() }); return; }
    throw new Recusa(404, 'Rota desconhecida. GET: /eu, /dda. PUT: /dda.');
  } catch (e) {
    const status = statusDoErro(e);
    const mensagem = e instanceof Error ? e.message : String(e);
    logger[status >= 500 ? 'error' : 'warn']('escritorio-api', { rota: req.path, metodo: req.method, status, mensagem });
    res.status(status).json({ ok: false, erro: status >= 500 ? 'Erro interno.' : mensagem });
  }
});

/** A tela: o retrato inteiro, com quando chegou, a quem edita a área Escritório; sem retrato guardado, not-found. */
export async function ddaParaTela(uid: string | undefined, deps: {
  funcionario(uid: string): Promise<Record<string, unknown> | undefined>;
  ler(): Promise<{ conteudo: Buffer; enviadoEm: string } | null>;
}) {
  if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
  if (!editaArea(await deps.funcionario(uid), 'escritorio')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  const lido = await deps.ler();
  if (!lido) throw new HttpsError('not-found', 'Ainda não há DDA: o robô do Financeiro ainda não enviou.');
  return { ...(JSON.parse(lido.conteudo.toString('utf8')) as Record<string, unknown>), enviadoEm: lido.enviadoEm };
}

export const escritorioDda = onCall({ region: REGIAO, timeoutSeconds: 60, memory: '256MiB' }, async (request) => {
  const retrato = await ddaParaTela(request.auth?.uid, {
    async funcionario(uid) { return (await db.collection('funcionarios').doc(uid).get()).data(); },
    async ler() {
      const atual = arquivo(CAMINHO_DDA);
      const [existe] = await atual.exists();
      if (!existe) return null;
      const [[conteudo], [meta]] = await Promise.all([atual.download(), atual.getMetadata()]);
      return { conteudo, enviadoEm: String((meta.metadata as Record<string, string> | undefined)?.enviadoEm ?? '') };
    },
  });
  logger.info('escritorio: DDA lido', { uid: request.auth?.uid });
  return retrato;
});

// Escritório › DDA (/escritorio/dda, 2026-12-21; Manuscript 03_APLICACAO_WEB/25_ESCRITORIO.md e 02_APIS_FUNCTIONS/10_APIS_POR_AREA.md#api-do-escritório).
// O retrato do DDA fica num arquivo só no Cloud Storage, escritorio/dda.json (o anterior em escritorio/dda-anterior.json), que só
// as Functions leem e gravam (storage.rules nega tudo fora das regras próprias), no molde do retrato de Compras:
// - escritorioApi (HTTP, robôs): a chave `X-Escritorio-Chave: escr_...` de uma pessoa da área Escritório; GET /eu, GET /dda (o que
//   está guardado, sem os dados), PUT /dda (troca o retrato) e PUT /conferencia (2026-12-23: a situação de cada boleto diante do ERP e
//   dos títulos diante do extrato, em escritorio/conferencia.json). PUT /lancador, GET /lancamentos e POST /lancamentos/{id} são a fila do Lançar no ERP (escritorioLancamento.ts). Os PUT e a fila só com chave de quem edita a área, conferidos antes de gravar.
// - escritorioDda (callable, a tela): devolve o retrato, com a conferência e o lançador (ou null) e as pessoas que editam a área, a quem edita a área Escritório (quem só vê o Controle não vê os boletos).
// O Admin SDK não passa pelas Rules: a área é conferida aqui.
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { getStorage } from 'firebase-admin/storage';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { dataLocal } from './fridayMondayConverter.js';
import {
  DdaInvalido, TAMANHO_MAXIMO_DDA, conferirConferencia, conferirDda, formatoChaveEscritorio, hashChaveEscritorio, pessoaDaChaveEscritorio, pessoasDoEscritorio,
  type ResumoConferencia, type ResumoDda,
} from './escritorioDominio.js';
import { LancamentoRecusado, conferirLancador, tiposDoRobo } from './escritorioLancamentoDominio.js';
import { avancarLancamento, filaDoRobo } from './escritorioLancamento.js';

const REGIAO = 'southamerica-east1';
export const CAMINHO_DDA = 'escritorio/dda.json';
export const CAMINHO_DDA_ANTERIOR = 'escritorio/dda-anterior.json';
export const CAMINHO_CONFERENCIA = 'escritorio/conferencia.json';
export const CAMINHO_LANCADOR = 'escritorio/lancador.json';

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

/** PUT /conferencia e PUT /lancador: grava o que já foi conferido. Não guarda o anterior: o robô refaz os dois várias vezes por dia. */
async function trocar(caminho: string, corpo: unknown, resumo: { geradoEm: string }, pessoa: Pessoa): Promise<number> {
  const conteudo = Buffer.from(JSON.stringify(corpo), 'utf8');
  await arquivo(caminho).save(conteudo, {
    resumable: false, contentType: 'application/json; charset=utf-8',
    metadata: { cacheControl: 'no-store', metadata: { enviadoEm: dataLocal(), enviadoPor: `${pessoa.nome} (${pessoa.uid})`.slice(0, 200), geradoEm: resumo.geradoEm } },
  });
  return conteudo.length;
}

const statusDoErro = (e: unknown) => (e instanceof Recusa ? e.status : e instanceof DdaInvalido ? 400 : e instanceof LancamentoRecusado ? 409 : 500);

export const escritorioApi = onRequest({ region: REGIAO, timeoutSeconds: 60, memory: '256MiB', maxInstances: 2, invoker: 'public' }, async (req, res) => {
  try {
    const rota = req.path.split('/').filter(Boolean).join('/');
    const ehPut = req.method === 'PUT' && ['dda', 'conferencia', 'lancador'].includes(rota);
    const lancamentoId = /^lancamentos\/([^/]+)$/.exec(rota)?.[1];
    const ehPasso = req.method === 'POST' && lancamentoId !== undefined;
    if (req.method !== 'GET' && !ehPut && !ehPasso) throw new Recusa(405, 'Use GET (consulta); só PUT /dda, /conferencia e /lancador e POST /lancamentos/{id} gravam.');
    const { pessoa, chaveId, edita } = await pessoaDoPedido(req.get('x-escritorio-chave'));
    const ehFila = req.method === 'GET' && rota === 'lancamentos';
    if ((ehPut || ehPasso || ehFila) && !edita) throw new Recusa(403, 'A chave precisa ser de quem edita a área Escritório.');
    if (ehFila) { res.status(200).json(await filaDoRobo(tiposDoRobo(req.query.grava), { uid: pessoa.uid, nome: pessoa.nome })); return; }
    if (ehPasso) {
      const passo = await avancarLancamento(lancamentoId, corpoDoDda(req.body, req.rawBody));
      if (!passo) throw new Recusa(404, 'Lançamento não encontrado.');
      logger.info('escritorio-api: lançamento', { uid: pessoa.uid, chave: chaveId, lancamento: lancamentoId, status: passo.status });
      res.status(200).json(passo);
      return;
    }
    if (ehPut) {
      const corpo = corpoDoDda(req.body, req.rawBody);
      if (rota === 'conferencia') {
        const conferencia: ResumoConferencia = conferirConferencia(corpo);
        const tamanho = await trocar(CAMINHO_CONFERENCIA, corpo, conferencia, pessoa);
        logger.info('escritorio-api: conferência trocada', { uid: pessoa.uid, chave: chaveId, ...conferencia, tamanho });
        res.status(200).json({ ok: true, conferencia, tamanho });
        return;
      }
      if (rota === 'lancador') {
        const lancador = conferirLancador(corpo);
        const tamanho = await trocar(CAMINHO_LANCADOR, corpo, lancador, pessoa);
        logger.info('escritorio-api: lançador trocado', { uid: pessoa.uid, chave: chaveId, ...lancador, tamanho });
        res.status(200).json({ ok: true, lancador, tamanho });
        return;
      }
      const resultado = await trocarDda(corpo, pessoa);
      logger.info('escritorio-api: DDA trocado', { uid: pessoa.uid, chave: chaveId, ...resultado.retrato, tamanho: resultado.tamanho });
      res.status(200).json(resultado);
      return;
    }
    logger.info('escritorio-api', { uid: pessoa.uid, chave: chaveId, metodo: req.method, rota: req.path });
    if (rota === 'eu') { res.status(200).json({ uid: pessoa.uid, nome: pessoa.nome, adm2: pessoa.adm2, edita }); return; }
    if (rota === 'dda') { res.status(200).json({ ok: true, guardado: await guardado() }); return; }
    throw new Recusa(404, 'Rota desconhecida. GET: /eu, /dda, /lancamentos. PUT: /dda, /conferencia, /lancador. POST: /lancamentos/{id}.');
  } catch (e) {
    const status = statusDoErro(e);
    const mensagem = e instanceof Error ? e.message : String(e);
    logger[status >= 500 ? 'error' : 'warn']('escritorio-api', { rota: req.path, metodo: req.method, status, mensagem });
    res.status(status).json({ ok: false, erro: status >= 500 ? 'Erro interno.' : mensagem });
  }
});

/** A tela: o retrato inteiro, com quando chegou e a conferência com o ERP (null se ainda não houver), a quem edita a área Escritório; sem retrato guardado, not-found. */
export async function ddaParaTela(uid: string | undefined, deps: {
  funcionario(uid: string): Promise<Record<string, unknown> | undefined>;
  ler(): Promise<{ conteudo: Buffer; enviadoEm: string } | null>;
  lerConferencia(): Promise<Buffer | null>;
  lerLancador(): Promise<Buffer | null>;
  pessoas(): Promise<{ uid: string; nome: string }[]>;
}) {
  if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
  if (!editaArea(await deps.funcionario(uid), 'escritorio')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  const [lido, conferencia, lancador, pessoas] = await Promise.all([deps.ler(), deps.lerConferencia(), deps.lerLancador(), deps.pessoas()]);
  if (!lido) throw new HttpsError('not-found', 'Ainda não há DDA: o robô do Financeiro ainda não enviou.');
  return {
    ...(JSON.parse(lido.conteudo.toString('utf8')) as Record<string, unknown>), enviadoEm: lido.enviadoEm,
    conferencia: conferencia ? JSON.parse(conferencia.toString('utf8')) as Record<string, unknown> : null,
    lancador: lancador ? JSON.parse(lancador.toString('utf8')) as Record<string, unknown> : null,
    pessoas,
  };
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
    async lerConferencia() {
      const [existe] = await arquivo(CAMINHO_CONFERENCIA).exists();
      return existe ? (await arquivo(CAMINHO_CONFERENCIA).download())[0] : null;
    },
    async lerLancador() {
      const [existe] = await arquivo(CAMINHO_LANCADOR).exists();
      return existe ? (await arquivo(CAMINHO_LANCADOR).download())[0] : null;
    },
    // Só uid e nome saem daqui: a tela não ganha leitura de funcionarios para escolher o responsável de uma pendência.
    async pessoas() {
      const f = db.collection('funcionarios');
      const [area, adm2] = await Promise.all([f.where('areas.escritorio', '==', 'editar').get(), f.where('perfis.adm2', '==', true).get()]);
      return pessoasDoEscritorio([...area.docs, ...adm2.docs].map((d) => ({ uid: d.id, dados: d.data() })));
    },
  });
  logger.info('escritorio: DDA lido', { uid: request.auth?.uid });
  return retrato;
});

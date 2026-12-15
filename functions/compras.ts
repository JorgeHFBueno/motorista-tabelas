// Compras do Almoxarifado (/almoxarifado/compras, até 2026-12-15 na Gestão; Manuscript 03_APLICACAO_WEB/21_COMPRAS.md e 02_APIS_FUNCTIONS/10_APIS_POR_AREA.md#api-de-compras).
// O retrato das compras de material fica num arquivo só no Cloud Storage, compras/retrato.json (o anterior em
// compras/retrato-anterior.json), que só as Functions leem e gravam (storage.rules nega tudo fora das regras próprias):
// - comprasApi (HTTP, robôs): a chave `X-Compras-Chave: cmpr_...` de uma pessoa da área Almoxarifado; GET /eu, GET /retrato (o que está
//   guardado, sem os dados) e PUT /retrato (troca o retrato, só chave de quem edita a área; conferido antes de gravar).
//   POST /whatsapp/entrar (2026-12-09): o token da ponte do WhatsApp das Cotações (tools/waha/ponte), só com chave de quem edita.
// - comprasRetrato (callable, a tela): devolve o retrato a quem vê a área Almoxarifado.
// O Admin SDK não passa pelas Rules: a área é conferida aqui.
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { db } from './firebaseAdmin.js';
import { editaArea, veArea } from './credenciais.js';
import { dataLocal } from './fridayMondayConverter.js';
import {
  RetratoInvalido, TAMANHO_MAXIMO_RETRATO, UID_PONTE_WHATSAPP, conferirRetrato, formatoChaveCompras, hashChaveCompras, marcasPonteWhatsapp,
  pessoaDaChaveCompras, type ResumoRetrato,
} from './comprasDominio.js';

const REGIAO = 'southamerica-east1';
export const CAMINHO_RETRATO = 'compras/retrato.json';
export const CAMINHO_ANTERIOR = 'compras/retrato-anterior.json';

type Pessoa = { uid: string; nome: string; adm2: boolean };
type Guardado = { tamanho: number; enviadoEm: string; enviadoPor: string; geradoEm: string; dadosAte: string };

class Recusa extends Error {
  constructor(readonly status: number, mensagem: string) { super(mensagem); }
}

const arquivo = (caminho: string) => getStorage().bucket().file(caminho);

/** O que está guardado (metadados do arquivo), ou null sem retrato. */
async function guardado(): Promise<Guardado | null> {
  const [existe] = await arquivo(CAMINHO_RETRATO).exists();
  if (!existe) return null;
  const [meta] = await arquivo(CAMINHO_RETRATO).getMetadata();
  const m = (meta.metadata ?? {}) as Record<string, string>;
  return { tamanho: Number(meta.size ?? 0), enviadoEm: m.enviadoEm ?? '', enviadoPor: m.enviadoPor ?? '', geradoEm: m.geradoEm ?? '', dadosAte: m.dadosAte ?? '' };
}

/** Pessoa da chave do cabeçalho; sem chave válida, 401 sem detalhes. Marca o último uso no máximo uma vez por hora. */
async function pessoaDoPedido(chave: unknown): Promise<{ pessoa: Pessoa; hash: string; chaveId: string; edita: boolean }> {
  if (!formatoChaveCompras(chave)) throw new Recusa(401, 'Não autorizado.');
  const hash = hashChaveCompras(chave);
  const ref = db.collection('compras-chaves-api').doc(hash);
  const registro = (await ref.get()).data();
  const funcionario = registro?.uid ? (await db.collection('funcionarios').doc(String(registro.uid)).get()).data() : undefined;
  const pessoa = pessoaDaChaveCompras(registro, funcionario);
  if (!pessoa) throw new Recusa(401, 'Não autorizado.');
  const agora = dataLocal();
  if (String(registro!.ultimo_uso ?? '').slice(0, 13) !== agora.slice(0, 13)) await ref.update({ ultimo_uso: agora }).catch(() => undefined);
  return { pessoa, hash, chaveId: hash.slice(0, 12), edita: editaArea(funcionario, 'almoxarifado') };
}

/** O corpo do PUT: o JSON já lido pelo Express ou o texto cru (robô que não manda Content-Type: application/json). */
function corpoDoRetrato(body: unknown, rawBody: Buffer | undefined): unknown {
  if (rawBody && rawBody.length > TAMANHO_MAXIMO_RETRATO) throw new Recusa(413, `O retrato passa de ${TAMANHO_MAXIMO_RETRATO / 1024 / 1024} MB.`);
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) return body;
  try { return JSON.parse((rawBody ?? Buffer.alloc(0)).toString('utf8')); } catch { throw new Recusa(400, 'O corpo precisa ser o retrato em JSON.'); }
}

/** PUT /retrato: confere, guarda o atual como anterior e grava o novo. */
async function trocarRetrato(retrato: unknown, pessoa: Pessoa): Promise<{ ok: true; retrato: ResumoRetrato; tamanho: number }> {
  const resumo = conferirRetrato(retrato);
  const conteudo = Buffer.from(JSON.stringify(retrato), 'utf8');
  const atual = arquivo(CAMINHO_RETRATO);
  const [existe] = await atual.exists();
  if (existe) await atual.copy(arquivo(CAMINHO_ANTERIOR));
  await atual.save(conteudo, {
    resumable: false, contentType: 'application/json; charset=utf-8',
    metadata: { cacheControl: 'no-store', metadata: { enviadoEm: dataLocal(), enviadoPor: `${pessoa.nome} (${pessoa.uid})`.slice(0, 200), geradoEm: resumo.geradoEm, dadosAte: resumo.dadosAte } },
  });
  return { ok: true, retrato: resumo, tamanho: conteudo.length };
}

const statusDoErro = (e: unknown) => (e instanceof Recusa ? e.status : e instanceof RetratoInvalido ? 400 : 500);

export const comprasApi = onRequest({ region: REGIAO, timeoutSeconds: 120, memory: '512MiB', maxInstances: 2, invoker: 'public' }, async (req, res) => {
  try {
    const rota = req.path.split('/').filter(Boolean).join('/');
    const ehPut = req.method === 'PUT' && rota === 'retrato';
    const ehPonte = req.method === 'POST' && rota === 'whatsapp/entrar';
    if (req.method !== 'GET' && !ehPut && !ehPonte) throw new Recusa(405, 'Use GET (consulta); só PUT /retrato e POST /whatsapp/entrar gravam.');
    const { pessoa, hash, chaveId, edita } = await pessoaDoPedido(req.get('x-compras-chave'));
    if (ehPonte) {
      if (!edita) throw new Recusa(403, 'A chave precisa ser de quem edita a área Almoxarifado.');
      const token = await getAuth().createCustomToken(UID_PONTE_WHATSAPP, marcasPonteWhatsapp(hash));
      logger.info('compras-api: ponte do WhatsApp entrou', { uid: pessoa.uid, chave: chaveId });
      res.status(200).json({ ok: true, token });
      return;
    }
    if (ehPut) {
      if (!edita) throw new Recusa(403, 'A chave precisa ser de quem edita a área Almoxarifado.');
      const resultado = await trocarRetrato(corpoDoRetrato(req.body, req.rawBody), pessoa);
      logger.info('compras-api: retrato trocado', { uid: pessoa.uid, chave: chaveId, ...resultado.retrato, tamanho: resultado.tamanho });
      res.status(200).json(resultado);
      return;
    }
    logger.info('compras-api', { uid: pessoa.uid, chave: chaveId, metodo: req.method, rota: req.path });
    if (rota === 'eu') { res.status(200).json({ uid: pessoa.uid, nome: pessoa.nome, adm2: pessoa.adm2, edita }); return; }
    if (rota === 'retrato') { res.status(200).json({ ok: true, guardado: await guardado() }); return; }
    throw new Recusa(404, 'Rota desconhecida. GET: /eu, /retrato. PUT: /retrato. POST: /whatsapp/entrar.');
  } catch (e) {
    const status = statusDoErro(e);
    const mensagem = e instanceof Error ? e.message : String(e);
    logger[status >= 500 ? 'error' : 'warn']('compras-api', { rota: req.path, metodo: req.method, status, mensagem });
    res.status(status).json({ ok: false, erro: status >= 500 ? 'Erro interno.' : mensagem });
  }
});

/** A tela: o retrato inteiro a quem vê a área Almoxarifado; sem retrato guardado, not-found. */
export async function retratoParaTela(uid: string | undefined, deps: { funcionario(uid: string): Promise<Record<string, unknown> | undefined>; ler(): Promise<Buffer | null> }) {
  if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
  if (!veArea(await deps.funcionario(uid), 'almoxarifado')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  const conteudo = await deps.ler();
  if (!conteudo) throw new HttpsError('not-found', 'Ainda não há retrato de compras: o robô do Financeiro ainda não enviou.');
  return JSON.parse(conteudo.toString('utf8')) as unknown;
}

export const comprasRetrato = onCall({ region: REGIAO, timeoutSeconds: 60, memory: '512MiB' }, async (request) => {
  const retrato = await retratoParaTela(request.auth?.uid, {
    async funcionario(uid) { return (await db.collection('funcionarios').doc(uid).get()).data(); },
    async ler() {
      const [existe] = await arquivo(CAMINHO_RETRATO).exists();
      if (!existe) return null;
      return (await arquivo(CAMINHO_RETRATO).download())[0];
    },
  });
  logger.info('compras: retrato lido', { uid: request.auth?.uid });
  return retrato;
});

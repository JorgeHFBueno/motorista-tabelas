// Ponte do WhatsApp das Cotações (Manuscript 01_FIRESTORE/COLECOES/whatsapp-conversas.md; instalação em ../README.md).
// Roda ao lado do WAHA, no PC de automações:
// - recebe os eventos do WAHA (só pela rede interna do Docker) e grava no Firebase as conversas, as mensagens, os arquivos e o
//   estado do número;
// - entrega pelo WAHA a fila whatsapp-saida, uma mensagem por vez, com "visto" e "digitando…" antes;
// - a cada 5 minutos grava o pulso e o estado do número (um PC desligado aparece como pulso parado).
// Entra no Firebase com o token da comprasApi (POST /whatsapp/entrar, chave cmpr_ de quem edita Compras) e só grava o que as
// Rules dão à ponte. Não registra o texto das mensagens no log.
import http from 'node:http';
import { setTimeout as esperar } from 'node:timers/promises';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithCustomToken } from 'firebase/auth';
import {
  Timestamp, collection, connectFirestoreEmulator, doc, getDocs, getFirestore, onSnapshot, query, runTransaction,
  serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { connectStorageEmulator, getStorage, ref, uploadBytes } from 'firebase/storage';
import {
  TAMANHO_MAXIMO_MIDIA, conversaDoEvento, cotacaoNoTexto, estadoValido, idDaMensagem, idDoc, mensagemDoEvento, motorDe, nomeDoArquivo,
  nomeDoContato, nomeDoMe, numeroDoChat, numeroDoMe, resumo, tempoDigitando,
} from './dominio.mjs';

const VERSAO = '1';
const env = process.env;
const semBarra = (url) => url.replace(/\/+$/, '');
const WAHA_URL = semBarra(env.WAHA_URL ?? 'http://waha:3000');
const WAHA_CHAVE = env.WAHA_API_KEY ?? '';
const SESSAO = env.WAHA_SESSAO ?? 'cotacoes';
const COMPRAS_CHAVE = env.COMPRAS_CHAVE ?? '';
const COMPRAS_API_URL = semBarra(env.COMPRAS_API_URL ?? 'https://southamerica-east1-app-motor-api.cloudfunctions.net/comprasApi');
const FIREBASE_CONFIG_URL = env.FIREBASE_CONFIG_URL ?? 'https://app-motor-api.web.app/__/firebase/init.json';
const PORTA = Number(env.PONTE_PORTA ?? 8080);
const PULSO_MS = Number(env.PONTE_PULSO_MS ?? 5 * 60 * 1000);

const log = (msg, extra = {}) => console.log(JSON.stringify({ em: new Date().toISOString(), msg, ...extra }));
function parar(msg) {
  log(msg);
  process.exit(1);
}
process.on('unhandledRejection', (e) => parar(`Erro inesperado: ${e?.code ?? e?.message ?? e}`));
process.on('SIGTERM', () => process.exit(0));

if (!WAHA_CHAVE || WAHA_CHAVE.startsWith('sha512:')) parar('WAHA_API_KEY precisa ser a chave do WAHA em texto (a que o init-waha mostra), não o hash.');
if (!/^cmpr_[A-Za-z0-9]{40}$/.test(COMPRAS_CHAVE)) parar('COMPRAS_CHAVE precisa ser uma chave cmpr_ de Cadastros → APIs, seção Compras.');

// ------------------------------------------------------------------ Firebase

const config = await fetch(FIREBASE_CONFIG_URL).then((r) => r.json()).catch(() => null);
if (!config?.projectId) parar(`Não li a configuração do Firebase em ${FIREBASE_CONFIG_URL}.`);
const app = initializeApp(config);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const hostPorta = (v) => { const [h, p] = v.split(':'); return [h, Number(p)]; };
if (env.PONTE_EMULADOR_AUTH) connectAuthEmulator(auth, env.PONTE_EMULADOR_AUTH, { disableWarnings: true });
if (env.PONTE_EMULADOR_FIRESTORE) connectFirestoreEmulator(db, ...hostPorta(env.PONTE_EMULADOR_FIRESTORE));
if (env.PONTE_EMULADOR_STORAGE) connectStorageEmulator(storage, ...hostPorta(env.PONTE_EMULADOR_STORAGE));

async function entrar() {
  const r = await fetch(`${COMPRAS_API_URL}/whatsapp/entrar`, { method: 'POST', headers: { 'X-Compras-Chave': COMPRAS_CHAVE } })
    .catch((e) => parar(`Não alcancei a comprasApi: ${e.message}.`));
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok || typeof corpo.token !== 'string') parar(`A comprasApi recusou a entrada (${r.status}): ${corpo.erro ?? 'sem detalhe'}.`);
  await signInWithCustomToken(auth, corpo.token);
  log('Entrou no Firebase.', { projeto: config.projectId });
}

// ------------------------------------------------------------------ WAHA

class ErroWaha extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

async function waha(metodo, caminho, corpo) {
  const r = await fetch(`${WAHA_URL}${caminho}`, {
    method: metodo,
    headers: { 'X-Api-Key': WAHA_CHAVE, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new ErroWaha(r.status, `O WAHA respondeu ${r.status} em ${metodo} ${caminho.split('?')[0]}.`);
  const texto = await r.text();
  try { return texto ? JSON.parse(texto) : null; } catch { return texto; }
}

/** Baixa o arquivo do WAHA (o endereço do evento pode apontar para localhost: vale só o caminho) e sobe para o Storage. */
async function subirMidia(conversaId, mensagemId, media) {
  const origem = new URL(media.url, WAHA_URL);
  const r = await fetch(`${WAHA_URL}${origem.pathname}${origem.search}`, { headers: { 'X-Api-Key': WAHA_CHAVE }, signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`O WAHA não entregou o arquivo (${r.status}).`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.byteLength > TAMANHO_MAXIMO_MIDIA) throw new Error('O arquivo passa de 32 MB.');
  const tipo = String(media.mimetype || r.headers.get('content-type') || 'application/octet-stream').slice(0, 120);
  const caminho = `whatsapp/${conversaId}/${nomeDoArquivo(mensagemId, tipo, media.filename)}`;
  await uploadBytes(ref(storage, caminho), bytes, { contentType: tipo });
  return { caminho, tipo, nome: media.filename ? String(media.filename).slice(0, 300) : null, tamanho: bytes.byteLength };
}

// ------------------------------------------------------------------ Eventos do WAHA

async function guardarMensagem(p) {
  const conversaId = conversaDoEvento(p);
  const m = mensagemDoEvento(p);
  const mensagemId = idDoc(m.id);
  if (!conversaId || !mensagemId) return;
  let midia = null;
  let midiaErro = null;
  if (p.hasMedia) {
    if (p.media?.url) {
      try {
        midia = await subirMidia(conversaId, mensagemId, p.media);
      } catch (e) {
        midiaErro = String(e?.message ?? e).slice(0, 300);
        log('O arquivo não subiu.', { conversaId, mensagemId, erro: midiaErro });
      }
    } else {
      midiaErro = typeof p.media?.error === 'string' ? p.media.error.slice(0, 300) : 'O WhatsApp não entregou o arquivo.';
    }
  }
  const em = Timestamp.fromMillis(m.emMs);
  await setDoc(doc(db, 'whatsapp-conversas', conversaId, 'mensagens', mensagemId), {
    id: m.id, de: m.de, texto: m.texto, em, origem: m.origem, ack: m.ack, midia, midiaErro, recebidaEm: serverTimestamp(),
  });
  const nome = m.de === 'fornecedor' ? nomeDoContato(p) : null;
  const cotacao = m.de === 'fornecedor' ? cotacaoNoTexto(m.texto) : null;
  await setDoc(doc(db, 'whatsapp-conversas', conversaId), {
    chatId: conversaId, numero: numeroDoChat(conversaId), ...(nome ? { nome } : {}), ...(cotacao ? { cotacao } : {}),
    ultimaTexto: resumo(m.texto, Boolean(p.hasMedia)), ultimaDe: m.de, ultimaEm: em, atualizadaEm: serverTimestamp(),
  }, { merge: true });
  log('Mensagem gravada.', { conversaId, mensagemId, de: m.de, arquivo: Boolean(midia) });
}

/** Entregue (2), lida (3)…: só das nossas mensagens. A confirmação que chega antes da mensagem é ignorada. */
async function guardarAck(p) {
  const conversaId = conversaDoEvento(p);
  const mensagemId = idDoc(idDaMensagem(p?.id));
  if (p?.fromMe !== true || !conversaId || !mensagemId || !Number.isInteger(p.ack) || p.ack < -1 || p.ack > 4) return;
  await updateDoc(doc(db, 'whatsapp-conversas', conversaId, 'mensagens', mensagemId), { ack: p.ack }).catch((e) => {
    if (!['not-found', 'permission-denied'].includes(e?.code)) throw e;
  });
}

let ultimoEstado = null;

async function gravarSessao(estado, extra = {}) {
  const mudou = estado !== ultimoEstado;
  ultimoEstado = estado;
  await setDoc(doc(db, 'whatsapp-sessao', SESSAO), {
    estado, ...(mudou ? { estadoEm: serverTimestamp() } : {}), pulso: serverTimestamp(), versaoPonte: VERSAO, ...extra,
  }, { merge: true });
  if (mudou) {
    log('Estado do número.', { estado });
    if (estado === 'WORKING') processarFila();
  }
}

async function tratarEvento(evento) {
  if (evento?.session && evento.session !== SESSAO) return;
  const p = evento?.payload ?? {};
  if (evento?.event === 'message.any') return guardarMensagem(p);
  if (evento?.event === 'message.ack') return guardarAck(p);
  if (evento?.event === 'session.status') {
    return gravarSessao(estadoValido(p.status), { numero: numeroDoMe(evento.me), nome: nomeDoMe(evento.me), motor: motorDe(evento.engine) });
  }
}

const servidor = http.createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/waha') {
    res.writeHead(404).end();
    return;
  }
  const partes = [];
  let tamanho = 0;
  req.on('data', (c) => {
    tamanho += c.length;
    if (tamanho > 5 * 1024 * 1024) req.destroy();
    else partes.push(c);
  });
  req.on('end', async () => {
    let evento;
    try {
      evento = JSON.parse(Buffer.concat(partes).toString('utf8'));
    } catch {
      res.writeHead(400).end();
      return;
    }
    try {
      await tratarEvento(evento);
      res.writeHead(200).end('ok');
    } catch (e) {
      // 500: o WAHA tenta de novo, e a ponte regrava o mesmo documento.
      log('Evento não gravado.', { evento: evento?.event, erro: e?.code ?? e?.message });
      res.writeHead(500).end();
    }
  });
});

// ------------------------------------------------------------------ Pulso

async function pulso() {
  let estado;
  let extra = {};
  try {
    const s = await waha('GET', `/api/sessions/${encodeURIComponent(SESSAO)}`);
    estado = estadoValido(s?.status);
    extra = { numero: numeroDoMe(s?.me), nome: nomeDoMe(s?.me), motor: motorDe(s?.engine) };
  } catch (e) {
    estado = e instanceof ErroWaha && e.status === 404 ? 'SEM_SESSAO' : 'SEM_WAHA';
  }
  await gravarSessao(estado, extra).catch((e) => log('Pulso não gravado.', { erro: e?.code ?? e?.message }));
}

// ------------------------------------------------------------------ Fila de saída

const pendentes = new Map(); // id → criadaEm (ms): a mais antiga sai primeiro
let processando = false;

async function enviar(id) {
  const refSaida = doc(db, 'whatsapp-saida', id);
  let dados;
  try {
    dados = await runTransaction(db, async (t) => {
      const s = await t.get(refSaida);
      if (!s.exists() || s.data().estado !== 'pendente') return null;
      t.update(refSaida, { estado: 'enviando' });
      return s.data();
    });
  } catch (e) {
    log('Não peguei a mensagem da fila.', { id, erro: e?.code ?? e?.message });
    return;
  }
  if (!dados) return;
  const { chatId, texto } = dados;
  try {
    const conversa = { session: SESSAO, chatId };
    await waha('POST', '/api/sendSeen', conversa).catch(() => undefined);
    await waha('POST', '/api/startTyping', conversa).catch(() => undefined);
    await esperar(tempoDigitando(texto));
    await waha('POST', '/api/stopTyping', conversa).catch(() => undefined);
    const enviada = await waha('POST', '/api/sendText', { ...conversa, text: texto });
    const mensagemId = idDaMensagem(enviada?.id).slice(0, 200) || null;
    await updateDoc(refSaida, { estado: 'enviada', enviadaEm: serverTimestamp(), mensagemId });
    log('Mensagem enviada.', { id, chatId });
  } catch (e) {
    const erro = String(e?.message ?? e).slice(0, 500);
    log('Erro ao enviar.', { id, chatId, erro });
    await updateDoc(refSaida, { estado: 'erro', erro }).catch((e2) => log('Não marquei o erro.', { id, erro: e2?.code ?? e2?.message }));
  }
}

/** Uma por vez, só com o número conectado; entre uma e outra, 1 a 3 s. */
async function processarFila() {
  if (processando) return;
  processando = true;
  try {
    while (pendentes.size && ultimoEstado === 'WORKING') {
      const [id] = [...pendentes].sort((a, b) => a[1] - b[1])[0];
      pendentes.delete(id);
      await enviar(id);
      await esperar(1000 + Math.random() * 2000);
    }
  } finally {
    processando = false;
  }
}

function observarFila() {
  onSnapshot(query(collection(db, 'whatsapp-saida'), where('estado', '==', 'pendente')), (snap) => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') pendentes.delete(ch.doc.id);
      else pendentes.set(ch.doc.id, ch.doc.data().criadaEm?.toMillis?.() ?? Date.now());
    }
    processarFila();
  }, (e) => parar(`A fila parou: ${e?.code ?? e?.message}.`));
}

/** Mensagem que ficou em "enviando" quando a ponte caiu: não dá para saber se saiu, então vira erro. */
async function fecharInterrompidas() {
  const s = await getDocs(query(collection(db, 'whatsapp-saida'), where('estado', '==', 'enviando')));
  for (const d of s.docs) {
    await updateDoc(d.ref, { estado: 'erro', erro: 'A ponte reiniciou durante o envio: confira a conversa antes de mandar de novo.' });
  }
}

// ------------------------------------------------------------------ Início

await entrar();
await fecharInterrompidas();
servidor.listen(PORTA, () => log('Ponte esperando o WAHA.', { porta: PORTA, sessao: SESSAO, versao: VERSAO }));
await pulso();
setInterval(pulso, PULSO_MS);
observarFila();

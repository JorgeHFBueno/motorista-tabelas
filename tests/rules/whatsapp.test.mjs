import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';

// WhatsApp das Cotações (Manuscript 01_FIRESTORE/COLECOES/whatsapp-conversas.md, 2026-12-09): a ponte do PC de automações
// entra com o token da comprasApi (marca whatsappPonte + hash de uma chave cmpr_ não revogada) e grava conversas, mensagens,
// estado do número e arquivos; a área Compras lê; quem edita Compras põe mensagens na fila de saída.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-wa-adm2',
  editar: 'uid-wa-editar',
  ver: 'uid-wa-ver',
  logistica: 'uid-wa-logistica',
  inativo: 'uid-wa-inativo',
};
const HASH = 'a'.repeat(64);
const HASH_REVOGADA = 'b'.repeat(64);
const HASH_DESCONHECIDA = 'c'.repeat(64);
const CHAT = '5551999990000@c.us';
const LID = '123456789012345@lid';

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const storageAs = (name) => env.authenticatedContext(identities[name]).storage();
const ponte = (chave = HASH, marca = true) => env.authenticatedContext('whatsapp-ponte', { whatsappPonte: marca, chave });

const conversa = (extra = {}) => ({
  chatId: CHAT, numero: '5551999990000', nome: 'Depósito Sintético', cotacao: 'COT-0418',
  ultimaTexto: 'Saco a R$ 35,40', ultimaDe: 'fornecedor', ultimaEm: Timestamp.fromMillis(1_765_000_000_000), atualizadaEm: serverTimestamp(),
  ...extra,
});
const mensagem = (extra = {}) => ({
  id: 'false_5551999990000@c.us_3EB0AAA', de: 'fornecedor', texto: 'Saco a R$ 35,40', em: Timestamp.fromMillis(1_765_000_000_000),
  origem: null, ack: null, midia: null, midiaErro: null, recebidaEm: serverTimestamp(),
  ...extra,
});
const sessao = (extra = {}) => ({
  estado: 'WORKING', estadoEm: serverTimestamp(), numero: '5551999991111', nome: 'Ledur Compras', motor: 'GOWS', pulso: serverTimestamp(), versaoPonte: '1',
  ...extra,
});
const saida = (autor, extra = {}) => ({
  chatId: CHAT, texto: 'Bom dia! Qual o prazo de entrega?', estado: 'pendente', criadaEm: serverTimestamp(), criadaPor: identities[autor],
  ...extra,
});

async function seed() {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}, ativo = true) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.editar, {}, { compras: 'editar' });
    await funcionario(identities.ver, {}, { compras: 'ver' });
    await funcionario(identities.logistica, {}, { logistica: 'editar' });
    await funcionario(identities.inativo, {}, { compras: 'editar' }, false);
    const chave = { uid: identities.editar, nome: 'Ponte WhatsApp', sufixo: 'abcd', criado_por: identities.adm2, criado_em: '2026-12-09 10:00:00' };
    await setDoc(doc(db, 'compras-chaves-api', HASH), { ...chave, revogada_em: null });
    await setDoc(doc(db, 'compras-chaves-api', HASH_REVOGADA), { ...chave, revogada_em: '2026-12-09 11:00:00', revogada_por: identities.adm2 });
    await setDoc(doc(db, 'whatsapp-conversas', LID), conversa({ chatId: LID, numero: null, cotacao: null, atualizadaEm: Timestamp.fromMillis(2) }));
    await setDoc(doc(db, 'whatsapp-sessao', 'cotacoes'), sessao({ estadoEm: Timestamp.fromMillis(1), pulso: Timestamp.fromMillis(1) }));
    await setDoc(doc(db, 'whatsapp-saida', 'lida'), saida('editar', { criadaEm: Timestamp.fromMillis(1) }));
  });
}

before(async () => {
  const emulatorConfig = { projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } };
  if (process.env.FIREBASE_STORAGE_EMULATOR_HOST) emulatorConfig.storage = { rules: await readFile('storage.rules', 'utf8') };
  env = await initializeTestEnvironment(emulatorConfig);
  await seed();
});

after(async () => env?.cleanup());

test('[firestore] WhatsApp: quem edita a área Compras lê conversas, mensagens, estado e fila; quem só vê (2026-12-16), outras áreas e inativos não', async () => {
  for (const name of ['editar', 'adm2']) {
    await assertSucceeds(getDocs(collection(dbAs(name), 'whatsapp-conversas')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'whatsapp-conversas', LID, 'mensagens')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'whatsapp-sessao')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'whatsapp-saida')));
  }
  for (const name of ['ver', 'logistica', 'inativo']) {
    await assertFails(getDocs(collection(dbAs(name), 'whatsapp-conversas')));
    await assertFails(getDocs(collection(dbAs(name), 'whatsapp-saida')));
  }
});

test('[firestore] WhatsApp: a ponte grava conversa, mensagem e estado no formato; quem é da área não grava', async () => {
  const db = ponte().firestore();
  await assertSucceeds(setDoc(doc(db, 'whatsapp-conversas', CHAT), conversa()));
  await assertSucceeds(setDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'false_5551999990000@c.us_3EB0AAA'), mensagem()));
  await assertSucceeds(setDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'true_5551999990000@c.us_3EB0BBB'), mensagem({
    id: 'true_5551999990000@c.us_3EB0BBB', de: 'nos', origem: 'api', ack: 1,
  })));
  await assertSucceeds(updateDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'true_5551999990000@c.us_3EB0BBB'), { ack: 3 }));
  await assertSucceeds(setDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'foto'), mensagem({
    id: 'foto', texto: '', midia: { caminho: `whatsapp/${CHAT}/foto.jpg`, tipo: 'image/jpeg', nome: null, tamanho: 2048 },
  })));
  await assertSucceeds(setDoc(doc(db, 'whatsapp-sessao', 'cotacoes'), sessao({ estado: 'SCAN_QR_CODE' })));
  await assertSucceeds(setDoc(doc(db, 'whatsapp-sessao', 'cotacoes'), { pulso: serverTimestamp() }, { merge: true }));

  const daArea = dbAs('editar');
  await assertFails(setDoc(doc(daArea, 'whatsapp-conversas', CHAT), conversa()));
  await assertFails(setDoc(doc(daArea, 'whatsapp-conversas', CHAT, 'mensagens', 'x'), mensagem({ id: 'x' })));
  await assertFails(setDoc(doc(daArea, 'whatsapp-sessao', 'cotacoes'), sessao()));
  await assertFails(deleteDoc(doc(db, 'whatsapp-conversas', CHAT)));
});

test('[firestore] WhatsApp: fora do formato a ponte é recusada', async () => {
  const db = ponte().firestore();
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', '120363000000000000@g.us'), conversa({ chatId: '120363000000000000@g.us' })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT), conversa({ chatId: LID })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT), conversa({ cotacao: 'cimento' })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT), conversa({ atualizadaEm: Timestamp.fromMillis(1) })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT), conversa({ extra: 1 })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'm1'), mensagem({ id: 'm1', de: 'robo' })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'm2'), mensagem({ id: 'm2', ack: 7 })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'm3'), mensagem({
    id: 'm3', midia: { caminho: `whatsapp/${LID}/m3.jpg`, tipo: 'image/jpeg', nome: null, tamanho: 1 },
  })));
  await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT, 'mensagens', 'm 4'), mensagem({ id: 'm4' })));
  await assertFails(setDoc(doc(db, 'whatsapp-sessao', 'cotacoes'), sessao({ estado: 'working' })));
  await assertFails(setDoc(doc(db, 'whatsapp-sessao', 'cotacoes'), sessao({ pulso: Timestamp.fromMillis(1) })));
});

test('[firestore] WhatsApp: sem a marca, com chave revogada ou desconhecida, a ponte não grava nem lê a fila', async () => {
  for (const ctx of [ponte(HASH, false), ponte(HASH_REVOGADA), ponte(HASH_DESCONHECIDA), ponte('nao-e-hash')]) {
    const db = ctx.firestore();
    await assertFails(setDoc(doc(db, 'whatsapp-conversas', CHAT), conversa()));
    await assertFails(setDoc(doc(db, 'whatsapp-sessao', 'cotacoes'), sessao()));
    await assertFails(getDocs(query(collection(db, 'whatsapp-saida'), where('estado', '==', 'pendente'))));
  }
  await assertFails(getDocs(collection(ponte().firestore(), 'whatsapp-conversas')));
});

test('[firestore] WhatsApp: quem edita Compras põe na fila (pendente, assinada, na hora); quem só vê, não', async () => {
  await assertSucceeds(setDoc(doc(dbAs('editar'), 'whatsapp-saida', 's1'), saida('editar')));
  await assertSucceeds(setDoc(doc(dbAs('adm2'), 'whatsapp-saida', 's2'), saida('adm2')));
  await assertFails(setDoc(doc(dbAs('ver'), 'whatsapp-saida', 's3'), saida('ver')));
  await assertFails(setDoc(doc(dbAs('inativo'), 'whatsapp-saida', 's4'), saida('inativo')));
  await assertFails(setDoc(doc(dbAs('editar'), 'whatsapp-saida', 's5'), saida('adm2')));
  await assertFails(setDoc(doc(dbAs('editar'), 'whatsapp-saida', 's6'), saida('editar', { estado: 'enviada' })));
  await assertFails(setDoc(doc(dbAs('editar'), 'whatsapp-saida', 's7'), saida('editar', { texto: '' })));
  await assertFails(setDoc(doc(dbAs('editar'), 'whatsapp-saida', 's8'), saida('editar', { chatId: '120363000000000000@g.us' })));
  await assertFails(setDoc(doc(dbAs('editar'), 'whatsapp-saida', 's9'), saida('editar', { criadaEm: Timestamp.fromMillis(1) })));
  await assertFails(updateDoc(doc(dbAs('editar'), 'whatsapp-saida', 's1'), { estado: 'enviando' }));
  await assertFails(deleteDoc(doc(dbAs('adm2'), 'whatsapp-saida', 's1')));
});

test('[firestore] WhatsApp: a ponte lê a fila e leva pendente → enviando → enviada ou erro, sem voltar', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'whatsapp-saida', 'f1'), saida('editar', { criadaEm: Timestamp.fromMillis(1) }));
    await setDoc(doc(db, 'whatsapp-saida', 'f2'), saida('editar', { criadaEm: Timestamp.fromMillis(1) }));
  });
  const db = ponte().firestore();
  await assertSucceeds(getDocs(query(collection(db, 'whatsapp-saida'), where('estado', '==', 'pendente'))));
  const f1 = doc(db, 'whatsapp-saida', 'f1');
  await assertFails(updateDoc(f1, { estado: 'enviada', enviadaEm: serverTimestamp() }));
  await assertFails(updateDoc(f1, { estado: 'enviando', texto: 'outro' }));
  await assertSucceeds(updateDoc(f1, { estado: 'enviando' }));
  await assertFails(updateDoc(f1, { estado: 'pendente' }));
  await assertFails(updateDoc(f1, { estado: 'enviada', enviadaEm: Timestamp.fromMillis(1) }));
  await assertSucceeds(updateDoc(f1, { estado: 'enviada', enviadaEm: serverTimestamp(), mensagemId: 'true_5551999990000@c.us_3EB0CCC' }));
  await assertFails(updateDoc(f1, { estado: 'erro', erro: 'x' }));
  const f2 = doc(db, 'whatsapp-saida', 'f2');
  await assertSucceeds(updateDoc(f2, { estado: 'enviando' }));
  await assertSucceeds(updateDoc(f2, { estado: 'erro', erro: 'O WAHA não respondeu.' }));
  await assertFails(deleteDoc(f2));
});

const storageTest = (name, fn) => test(name, { skip: !process.env.FIREBASE_STORAGE_EMULATOR_HOST }, fn);
const jpg = new Uint8Array([255, 216, 255, 224]);

storageTest('[storage] WhatsApp: a ponte grava (e regrava) o arquivo da conversa, até 32 MB; a área Compras lê', async () => {
  const caminho = `whatsapp/${CHAT}/false_5551999990000@c.us_3EB0AAA.jpg`;
  const storage = ponte().storage();
  await assertSucceeds(uploadBytes(ref(storage, caminho), jpg, { contentType: 'image/jpeg' }));
  await assertSucceeds(uploadBytes(ref(storage, caminho), jpg, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(ref(storage, `whatsapp/120363000000000000@g.us/x.jpg`), jpg, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(ref(storage, `whatsapp/${CHAT}/grande.pdf`), new Uint8Array(32 * 1024 * 1024 + 1), { contentType: 'application/pdf' }));
  await assertFails(uploadBytes(ref(ponte(HASH_REVOGADA).storage(), `whatsapp/${CHAT}/r.jpg`), jpg, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(ref(storageAs('editar'), `whatsapp/${CHAT}/e.jpg`), jpg, { contentType: 'image/jpeg' }));
  await assertSucceeds(getBytes(ref(storageAs('editar'), caminho)));
  await assertFails(getBytes(ref(storageAs('ver'), caminho)));
  await assertFails(getBytes(ref(storageAs('logistica'), caminho)));
});

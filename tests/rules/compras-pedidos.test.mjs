import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

// Pedidos de compra (Manuscript 01_FIRESTORE/COLECOES/compras-pedidos.md, 2026-12-16): quem vê Compras abre, lê e cancela o
// próprio; quem edita Compras lê todos e decide. O número vem de compras-contadores/pedidos, somado na mesma gravação.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-cp-adm2',
  editar: 'uid-cp-editar',
  ver: 'uid-cp-ver',
  outro: 'uid-cp-outro', // também vê Compras
  mecanica: 'uid-cp-mecanica',
};

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();

const pedido = (numero, quem, extra = {}) => ({
  numero, item: 'Luva de raspa', quantidade: 10, unidade: 'par', detalhes: '', destino: 'Oficina', fornecedor: '',
  solicitante: { id: identities[quem], nome: quem }, criadoEm: '2026-12-16T10:00', criadoPor: identities[quem],
  prioridadeSugerida: 'normal', precisaAte: '2026-12-20', prioridade: null, prazoPrevisto: null, status: 'aberto',
  motivo: null, cotacao: null, historico: [{ em: '2026-12-16T10:00', quem, texto: 'Abriu o pedido' }], origem: null,
  registradoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
});

/** Abre o pedido como o app: soma o contador e grava o pedido na mesma gravação. */
async function abrir(quem, numero, extra = {}, contador = numero) {
  const db = dbAs(quem);
  const lote = writeBatch(db);
  lote.update(doc(db, 'compras-contadores', 'pedidos'), { ultimo: contador });
  lote.set(doc(db, 'compras-pedidos', String(numero)), pedido(numero, quem, extra));
  return lote.commit();
}

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, ativo: true, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.editar, {}, { compras: 'editar' });
    await funcionario(identities.ver, {}, { compras: 'ver' });
    await funcionario(identities.outro, {}, { compras: 'ver' });
    await funcionario(identities.mecanica, {}, { mecanica: 'editar' });
    const t = Timestamp.fromMillis(1);
    await setDoc(doc(db, 'compras-contadores', 'pedidos'), { ultimo: 3 });
    await setDoc(doc(db, 'compras-pedidos', '1'), { ...pedido(1, 'ver'), registradoEm: t, atualizadoEm: t });
    await setDoc(doc(db, 'compras-pedidos', '2'), { ...pedido(2, 'outro'), registradoEm: t, atualizadoEm: t });
    // Vindo do Friday: sem quem pediu, sem quantidade, sem onde e sem data.
    await setDoc(doc(db, 'compras-pedidos', '3'), {
      ...pedido(3, 'editar'), solicitante: null, criadoPor: null, quantidade: null, unidade: '', destino: '', precisaAte: null, status: 'entregue',
      origem: { fridayItem: 1, fridayGrupo: 'Finalizado', fridayStatus: 'Finalizado / Recebido', arquivado: true }, registradoEm: t, atualizadoEm: t,
    });
  });
});

after(async () => env?.cleanup());

test('[firestore] compras-pedidos: editar reads every request; ver reads only its own', async () => {
  await assertSucceeds(getDocs(collection(dbAs('editar'), 'compras-pedidos')));
  await assertSucceeds(getDocs(collection(dbAs('adm2'), 'compras-pedidos')));
  await assertSucceeds(getDoc(doc(dbAs('ver'), 'compras-pedidos', '1')));
  await assertSucceeds(getDocs(query(collection(dbAs('ver'), 'compras-pedidos'), where('solicitante.id', '==', identities.ver))));
  await assertFails(getDoc(doc(dbAs('ver'), 'compras-pedidos', '2')));
  await assertFails(getDoc(doc(dbAs('ver'), 'compras-pedidos', '3')));
  await assertFails(getDocs(collection(dbAs('ver'), 'compras-pedidos')));
  await assertFails(getDocs(collection(dbAs('mecanica'), 'compras-pedidos')));
});

test('[firestore] compras-pedidos: ver opens its own request with the next number, together with the counter', async () => {
  await assertFails(abrir('ver', 4, { solicitante: { id: identities.outro, nome: 'outro' } }));
  await assertFails(abrir('ver', 4, { status: 'aprovado' }));
  await assertFails(abrir('ver', 4, { prioridade: 'alta' }));
  await assertFails(abrir('ver', 4, { quantidade: null }));
  await assertFails(abrir('ver', 4, { destino: '' }));
  await assertFails(abrir('ver', 4, { precisaAte: null }));
  await assertFails(abrir('ver', 5, {}, 5)); // pula um número
  await assertFails(abrir('mecanica', 4));
  const db = dbAs('ver');
  await assertFails(setDoc(doc(db, 'compras-pedidos', '4'), pedido(4, 'ver'))); // sem somar o contador
  await assertFails(updateDoc(doc(db, 'compras-contadores', 'pedidos'), { ultimo: 4 })); // contador sem pedido
  await assertSucceeds(abrir('ver', 4));
  await assertSucceeds(abrir('outro', 5));
});

test('[firestore] compras-pedidos: editar decides and completes; number, creation and origin stay', async () => {
  const db = dbAs('editar');
  await assertSucceeds(updateDoc(doc(db, 'compras-pedidos', '1'), { status: 'aprovado', prioridade: 'alta', prazoPrevisto: '2026-12-22', atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'compras-pedidos', '3'), { quantidade: 2, destino: 'Obra X', solicitante: { id: null, nome: 'Brayan' }, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '1'), { status: 'negado', motivo: null, atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'compras-pedidos', '1'), { status: 'negado', motivo: 'Tem no almoxarifado', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '1'), { numero: 9, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '3'), { origem: null, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '1'), { status: 'perdido', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '1'), { status: 'pedido' })); // sem atualizadoEm
  await assertFails(updateDoc(doc(dbAs('ver'), 'compras-pedidos', '4'), { item: 'Outro', atualizadoEm: serverTimestamp() }));
});

test('[firestore] compras-pedidos: the requester cancels only its own request while Aberto; nobody creates or deletes the counter', async () => {
  await assertFails(deleteDoc(doc(dbAs('outro'), 'compras-pedidos', '4')));
  await assertSucceeds(deleteDoc(doc(dbAs('ver'), 'compras-pedidos', '4')));
  await assertFails(deleteDoc(doc(dbAs('ver'), 'compras-pedidos', '1'))); // já negado
  await assertFails(deleteDoc(doc(dbAs('editar'), 'compras-pedidos', '5')));
  await assertFails(deleteDoc(doc(dbAs('adm2'), 'compras-contadores', 'pedidos')));
  await assertFails(setDoc(doc(dbAs('adm2'), 'compras-contadores', 'outro'), { ultimo: 0 }));
});

test('[firestore] compras-pedidos: a request opened from a checklist damage keeps the link (2026-12-17)', async () => {
  const checklist = { id: 'chk-1', itemId: 'pneus', item: 'Pneus', fotos: ['checklists-v2/chk-1/pneus_1.jpg'] };
  await assertFails(abrir('ver', 6, { checklist: { ...checklist, extra: 1 } }));
  await assertFails(abrir('ver', 6, { checklist: { ...checklist, id: '' } }));
  await assertFails(abrir('ver', 6, { checklist: { id: 'chk-1', itemId: 'pneus', item: 'Pneus' } })); // sem fotos
  await assertFails(abrir('ver', 6, { checklist: { ...checklist, fotos: Array.from({ length: 21 }, (_, i) => `f${i}`) } }));
  await assertFails(abrir('ver', 6, { checklist: 'chk-1' }));
  await assertSucceeds(abrir('ver', 6, { checklist }));
  await assertSucceeds(getDocs(query(collection(dbAs('ver'), 'compras-pedidos'), where('solicitante.id', '==', identities.ver), where('checklist.id', '==', 'chk-1'))));
  // O Compras decide, mas a ligação não muda nem sai.
  const db = dbAs('editar');
  await assertSucceeds(updateDoc(doc(db, 'compras-pedidos', '6'), { status: 'em_analise', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '6'), { checklist: { ...checklist, item: 'Outro' }, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '1'), { checklist, atualizadoEm: serverTimestamp() }));
});

test('[firestore] compras-pedidos: the requester changes its own request until it is approved, with one more history event (2026-12-21)', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const t = Timestamp.fromMillis(1);
    await setDoc(doc(db, 'compras-pedidos', '50'), { ...pedido(50, 'ver'), registradoEm: t, atualizadoEm: t });
    await setDoc(doc(db, 'compras-pedidos', '51'), { ...pedido(51, 'ver'), status: 'em_analise', registradoEm: t, atualizadoEm: t });
    await setDoc(doc(db, 'compras-pedidos', '52'), { ...pedido(52, 'ver'), status: 'aprovado', prioridade: 'alta', registradoEm: t, atualizadoEm: t });
  });
  const db = dbAs('ver');
  const historico = (n) => [...pedido(n, 'ver').historico, { em: '2026-12-21T10:00', quem: 'ver', texto: 'Alterou o pedido: quantidade: 10 par → 12 par' }];
  const mudar = (n, extra) => updateDoc(doc(db, 'compras-pedidos', String(n)), { quantidade: 12, historico: historico(n), atualizadoEm: serverTimestamp(), ...extra });
  await assertSucceeds(mudar(50));
  await assertSucceeds(mudar(51, { item: 'Luva nitrílica', destino: 'Fábrica', precisaAte: '2026-12-28', prioridadeSugerida: 'alta', detalhes: 'G', unidade: 'cx' }));
  await assertFails(mudar(52)); // já aprovado
  await assertFails(updateDoc(doc(dbAs('outro'), 'compras-pedidos', '50'), { quantidade: 13, historico: [...historico(50), historico(50)[1]], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'compras-pedidos', '50'), { quantidade: 14, atualizadoEm: serverTimestamp() })); // sem o evento no histórico
  await assertFails(mudar(50, { quantidade: 15, prioridade: 'urgente' })); // decisão do Compras
  await assertFails(mudar(50, { quantidade: 15, status: 'aprovado' }));
  await assertFails(mudar(50, { quantidade: 15, fornecedor: 'X' }));
  await assertFails(mudar(50, { quantidade: null }));
  await assertFails(mudar(50, { quantidade: 15, destino: '' }));
  await assertFails(mudar(50, { quantidade: 15, precisaAte: null }));
});

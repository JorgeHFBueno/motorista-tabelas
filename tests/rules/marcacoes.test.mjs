import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

// Marcação por página (Manuscript 01_FIRESTORE/COLECOES/marcacoes.md): só as Functions gravam; o adm2 lê todas e cada
// participante as suas (versão 2, UpDog: tarefa com conversa); quem foi marcado grava só a própria primeira abertura,
// com a hora do servidor e o canal; ninguém apaga.
const projectId = 'demo-firebase-rules';
let env;

const ids = {
  adm2: 'uid-marc-adm2',
  autor: 'uid-marc-autor',
  marcado: 'uid-marc-marcado',
  outro: 'uid-marc-outro',
  entrou: 'uid-marc-entrou',
  estranho: 'uid-marc-estranho',
};

const dbAs = (name) => env.authenticatedContext(ids[name]).firestore();
const marcacao = (db, id = 'm1') => doc(db, 'marcacoes', id);
const dados = () => ({
  schemaVersion: 1, deUid: ids.autor, deNome: 'Autor', para: [ids.marcado, ids.outro], rota: '/erp', titulo: 'ERP',
  campo: null, mensagem: 'Confere?', criadoEm: new Date('2026-12-08T12:00:00Z'), abertoEm: {},
});

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo: true, perfis: { adm2: false, ...perfis }, areas,
    });
    await funcionario(ids.adm2, { adm2: true });
    await funcionario(ids.autor, {}, { erp: 'editar' });
    await funcionario(ids.marcado, {}, { engenharia: 'ver' });
    await funcionario(ids.outro, {}, { compras: 'ver' });
    await funcionario(ids.entrou, {}, { compras: 'ver' });
    await funcionario(ids.estranho, {}, { compras: 'ver' });
    await setDoc(marcacao(db), dados());
    await setDoc(marcacao(db, 'm2'), dados());
    // Versão 2: participantes (quem entrou depois pela conversa) e a conversa.
    await setDoc(marcacao(db, 'v2'), {
      ...dados(), schemaVersion: 2, participantes: [ids.autor, ids.marcado, ids.outro, ids.entrou], situacao: 'aberta', abertoVia: {},
    });
    await setDoc(doc(db, 'marcacoes', 'v2', 'mensagens', 'x1'), { deUid: ids.marcado, deNome: 'Marcado', texto: 'Vi', criadoEm: new Date() });
    await setDoc(doc(db, 'marcacoes', 'm1', 'mensagens', 'x1'), { deUid: ids.marcado, deNome: 'Marcado', texto: 'Vi', criadoEm: new Date() });
  });
});

after(async () => env?.cleanup());

test('[firestore] marcacoes: adm2 reads all; participants read theirs; others nothing', async () => {
  await assertSucceeds(getDoc(marcacao(dbAs('adm2'))));
  await assertSucceeds(getDocs(collection(dbAs('adm2'), 'marcacoes')));
  for (const quem of ['autor', 'marcado']) {
    await assertSucceeds(getDoc(marcacao(dbAs(quem))));
    await assertSucceeds(getDoc(marcacao(dbAs(quem), 'v2')));
    await assertFails(getDocs(collection(dbAs(quem), 'marcacoes')));
  }
  await assertSucceeds(getDoc(marcacao(dbAs('entrou'), 'v2')));
  await assertFails(getDoc(marcacao(dbAs('entrou'))));
  await assertFails(getDoc(marcacao(dbAs('estranho'), 'v2')));
});

test('[firestore] marcacoes: the participant lists their own tasks (UpDog query)', async () => {
  for (const quem of ['autor', 'entrou']) {
    const q = query(collection(dbAs(quem), 'marcacoes'), where('participantes', 'array-contains', ids[quem]), where('situacao', '==', 'aberta'));
    const r = await assertSucceeds(getDocs(q));
    if (!r.docs.some((d) => d.id === 'v2')) throw new Error('v2 fora da lista');
  }
  await assertFails(getDocs(query(collection(dbAs('estranho'), 'marcacoes'), where('participantes', 'array-contains', ids.autor))));
});

test('[firestore] marcacoes/mensagens: participants and adm2 read; nobody writes from a screen', async () => {
  const msgs = (quem, id = 'v2') => collection(dbAs(quem), 'marcacoes', id, 'mensagens');
  for (const quem of ['adm2', 'autor', 'marcado', 'entrou']) await assertSucceeds(getDocs(msgs(quem)));
  await assertSucceeds(getDocs(msgs('marcado', 'm1')));
  await assertFails(getDocs(msgs('estranho')));
  await assertFails(getDocs(msgs('entrou', 'm1')));
  await assertFails(setDoc(doc(msgs('autor'), 'nova'), { deUid: ids.autor, texto: 'x', criadoEm: serverTimestamp() }));
  await assertFails(deleteDoc(doc(msgs('adm2'), 'x1')));
});

test('[firestore] marcacoes: nobody creates or deletes from a screen, not even adm2', async () => {
  await assertFails(setDoc(marcacao(dbAs('autor'), 'nova'), { ...dados(), criadoEm: serverTimestamp() }));
  await assertFails(setDoc(marcacao(dbAs('adm2'), 'nova'), { ...dados(), criadoEm: serverTimestamp() }));
  await assertFails(deleteDoc(marcacao(dbAs('adm2'))));
});

test('[firestore] marcacoes: the tagged person records their own first opening with the server time, once', async () => {
  const db = dbAs('marcado');
  await assertFails(updateDoc(marcacao(db), { [`abertoEm.${ids.marcado}`]: new Date() }));
  await assertFails(updateDoc(marcacao(db), { [`abertoEm.${ids.outro}`]: serverTimestamp() }));
  await assertFails(updateDoc(marcacao(db), { [`abertoEm.${ids.marcado}`]: serverTimestamp(), mensagem: 'x' }));
  await assertSucceeds(updateDoc(marcacao(db), { [`abertoEm.${ids.marcado}`]: serverTimestamp() }));
  await assertFails(updateDoc(marcacao(db), { [`abertoEm.${ids.marcado}`]: serverTimestamp() }));
  await assertSucceeds(updateDoc(marcacao(dbAs('outro')), { [`abertoEm.${ids.outro}`]: serverTimestamp() }));
});

test('[firestore] marcacoes: the author, adm2 and people not tagged record nothing', async () => {
  await assertFails(updateDoc(marcacao(dbAs('autor'), 'm2'), { [`abertoEm.${ids.autor}`]: serverTimestamp() }));
  await assertFails(updateDoc(marcacao(dbAs('adm2'), 'm2'), { [`abertoEm.${ids.adm2}`]: serverTimestamp() }));
  await assertFails(updateDoc(marcacao(dbAs('autor'), 'm2'), { [`abertoEm.${ids.marcado}`]: serverTimestamp() }));
});

test('[firestore] marcacoes: the opening may carry the channel (aviso or updog), only the caller own', async () => {
  await assertFails(updateDoc(marcacao(dbAs('marcado'), 'v2'), { [`abertoEm.${ids.marcado}`]: serverTimestamp(), [`abertoVia.${ids.marcado}`]: 'outro' }));
  await assertFails(updateDoc(marcacao(dbAs('marcado'), 'v2'), { [`abertoEm.${ids.marcado}`]: serverTimestamp(), [`abertoVia.${ids.outro}`]: 'updog' }));
  await assertSucceeds(updateDoc(marcacao(dbAs('marcado'), 'v2'), { [`abertoEm.${ids.marcado}`]: serverTimestamp(), [`abertoVia.${ids.marcado}`]: 'updog' }));
  await assertFails(updateDoc(marcacao(dbAs('marcado'), 'v2'), { [`abertoVia.${ids.marcado}`]: 'aviso' }));
  // Versão 1 (sem abertoVia) também aceita o canal.
  await assertSucceeds(updateDoc(marcacao(dbAs('marcado'), 'm2'), { [`abertoEm.${ids.marcado}`]: serverTimestamp(), [`abertoVia.${ids.marcado}`]: 'aviso' }));
});

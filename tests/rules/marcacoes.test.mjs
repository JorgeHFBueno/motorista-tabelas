import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

// Marcação por página (Manuscript 01_FIRESTORE/COLECOES/marcacoes.md): só a Function grava; o adm2 lê; quem foi
// marcado grava só a própria primeira abertura, com a hora do servidor; ninguém apaga.
const projectId = 'demo-firebase-rules';
let env;

const ids = {
  adm2: 'uid-marc-adm2',
  autor: 'uid-marc-autor',
  marcado: 'uid-marc-marcado',
  outro: 'uid-marc-outro',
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
    await setDoc(marcacao(db), dados());
    await setDoc(marcacao(db, 'm2'), dados());
  });
});

after(async () => env?.cleanup());

test('[firestore] marcacoes: only adm2 reads, one or the list', async () => {
  await assertSucceeds(getDoc(marcacao(dbAs('adm2'))));
  await assertSucceeds(getDocs(collection(dbAs('adm2'), 'marcacoes')));
  for (const quem of ['autor', 'marcado']) {
    await assertFails(getDoc(marcacao(dbAs(quem))));
    await assertFails(getDocs(collection(dbAs(quem), 'marcacoes')));
  }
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

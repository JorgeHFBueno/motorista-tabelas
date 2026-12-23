import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

// ERP, produtos (Manuscript 01_FIRESTORE/COLECOES/erp-produtos.md): erp-produtos/{codigo} e o índice erp-indices/produtos-N. Quem tem
// o módulo lê (erp-acesso.test.mjs); ninguém grava pelo cliente (a Function erpProdutoGravar e a limpeza gravam). Contador e histórico ficam fechados.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-prod-adm2',
  erp: 'uid-prod-erp-editar', // edita a área erp, sem adm2
  outro: 'uid-prod-outro',
  inativo: 'uid-prod-inativo',
};
const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const produto = { codigo: '10006', descricao: 'CIMENTO', ativo: true };

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}, ativo = true) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.erp, {}, { erp: 'editar' });
    await funcionario(identities.outro, {}, { comercial: 'editar' });
    await funcionario(identities.inativo, { adm2: true }, {}, false);
    await setDoc(doc(db, 'erp-produtos', '10006'), produto);
    await setDoc(doc(db, 'erp-indices', 'produtos-2'), { itens: [{ codigo: '10006', descricao: 'CIMENTO' }] });
    await setDoc(doc(db, 'erp-contadores', 'produtos'), { proximaBase: 7006 });
    await setDoc(doc(db, 'erp-historico', 'h1'), { colecao: 'erp-produtos', codigo: '10006' });
  });
});

after(async () => env?.cleanup());

test('[firestore] erp-produtos and erp-indices: the erp area alone does not read; an active adm2 does', async () => {
  for (const [colecao, id] of [['erp-produtos', '10006'], ['erp-indices', 'produtos-2']]) {
    await assertSucceeds(getDoc(doc(dbAs('adm2'), colecao, id)));
    for (const quem of ['erp', 'outro', 'inativo']) await assertFails(getDoc(doc(dbAs(quem), colecao, id)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), colecao, id)));
  }
});

test('[firestore] erp-produtos and erp-indices: nobody writes from the client, not even adm2', async () => {
  const db = dbAs('adm2');
  await assertFails(setDoc(doc(db, 'erp-produtos', '10006'), produto));
  await assertFails(updateDoc(doc(db, 'erp-produtos', '10006'), { descricao: 'X' }));
  await assertFails(setDoc(doc(db, 'erp-produtos', '70068'), produto));
  await assertFails(deleteDoc(doc(db, 'erp-produtos', '10006')));
  await assertFails(setDoc(doc(db, 'erp-indices', 'produtos-2'), { itens: [] }));
});

test('[firestore] erp-contadores closed to the client; erp-historico only read by adm2', async () => {
  const db = dbAs('adm2');
  await assertFails(getDoc(doc(db, 'erp-contadores', 'produtos')));
  await assertFails(setDoc(doc(db, 'erp-contadores', 'produtos'), { proximaBase: 1 }));
  await assertSucceeds(getDoc(doc(db, 'erp-historico', 'h1')));
  await assertFails(getDoc(doc(dbAs('erp'), 'erp-historico', 'h1')));
  await assertFails(setDoc(doc(db, 'erp-historico', 'h2'), { colecao: 'erp-produtos' }));
});

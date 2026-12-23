import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

// ERP, pessoas (Manuscript 01_FIRESTORE/COLECOES/erp-pessoas.md): erp-pessoas/{codigo} e o índice erp-indices/pessoas-N. Quem tem
// o módulo lê (erp-acesso.test.mjs) (CPF, endereço e telefones em claro); ninguém grava pelo cliente (a Function erpPessoaGravar e a limpeza gravam).
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-pes-adm2',
  erp: 'uid-pes-erp-editar', // edita a área erp, sem adm2
  outro: 'uid-pes-outro',
  inativo: 'uid-pes-inativo',
};
const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = { codigo: '7', nome: 'TESTE', documento: '52998224725', ativo: true };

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
    await setDoc(doc(db, 'erp-pessoas', '7'), pessoa);
    await setDoc(doc(db, 'erp-indices', 'pessoas-1'), { itens: [{ codigo: '7', nome: 'TESTE' }] });
  });
});

after(async () => env?.cleanup());

test('[firestore] erp-pessoas: the erp area alone does not read; an active adm2 does', async () => {
  for (const [colecao, id] of [['erp-pessoas', '7'], ['erp-indices', 'pessoas-1']]) {
    await assertSucceeds(getDoc(doc(dbAs('adm2'), colecao, id)));
    for (const quem of ['erp', 'outro', 'inativo']) await assertFails(getDoc(doc(dbAs(quem), colecao, id)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), colecao, id)));
  }
});

test('[firestore] erp-pessoas: nobody writes from the client, not even adm2', async () => {
  const db = dbAs('adm2');
  await assertFails(setDoc(doc(db, 'erp-pessoas', '7'), pessoa));
  await assertFails(updateDoc(doc(db, 'erp-pessoas', '7'), { nome: 'X' }));
  await assertFails(setDoc(doc(db, 'erp-pessoas', '12611'), pessoa));
  await assertFails(deleteDoc(doc(db, 'erp-pessoas', '7')));
  await assertFails(setDoc(doc(db, 'erp-indices', 'pessoas-1'), { itens: [] }));
});


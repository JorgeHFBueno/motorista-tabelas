import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

// ERP, catálogos (Manuscript 01_FIRESTORE/COLECOES/erp-catalogos.md): erp-catalogos/{catálogo}, um cadastro pequeno inteiro por
// documento. Quem tem o módulo lê (erp-acesso.test.mjs); a área erp sozinha, não; ninguém grava pelo cliente (a Function erpCatalogoGravar e as ferramentas da limpeza gravam).
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-cat-adm2',
  erp: 'uid-cat-erp-editar', // edita a área erp, sem adm2
  outro: 'uid-cat-outro',
  inativo: 'uid-cat-inativo',
};
const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const unidades = { itens: [{ sigla: 'UN', descricao: 'UNIDADE' }] };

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
    await setDoc(doc(db, 'erp-catalogos', 'unidades'), unidades);
  });
});

after(async () => env?.cleanup());

test('[firestore] erp-catalogos: the erp area alone does not read; an active adm2 does', async () => {
  await assertSucceeds(getDoc(doc(dbAs('adm2'), 'erp-catalogos', 'unidades')));
  for (const quem of ['erp', 'outro', 'inativo']) await assertFails(getDoc(doc(dbAs(quem), 'erp-catalogos', 'unidades')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'erp-catalogos', 'unidades')));
});

test('[firestore] erp-catalogos: nobody writes from the client, not even adm2', async () => {
  const db = dbAs('adm2');
  await assertFails(setDoc(doc(db, 'erp-catalogos', 'unidades'), unidades));
  await assertFails(updateDoc(doc(db, 'erp-catalogos', 'unidades'), { itens: [] }));
  await assertFails(setDoc(doc(db, 'erp-catalogos', 'novo'), { itens: [] }));
  await assertFails(deleteDoc(doc(db, 'erp-catalogos', 'unidades')));
});

import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

// ERP, títulos (Manuscript 01_FIRESTORE/COLECOES/erp-financeiro.md): erp-titulos/{codigo} e a lista dos abertos erp-indices/titulos-abertos-P/R;
// as baixas (parte 2): erp-recibos, erp-movimentos e erp-saldos; o extrato e a conciliação (parte 4): erp-extratos e erp-conciliacoes; os cheques (parte 5): erp-cheques; o orçamento (2026-12-15): erp-orcamento; e a contabilidade (2026-12-15): erp-contabilidade.
// Quem tem o módulo lê (erp-acesso.test.mjs); a área erp sozinha, não; ninguém grava pelo cliente (as Functions erpTituloGravar, erpTituloCancelar e erpTituloExcluir gravam).
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-tit-adm2',
  erp: 'uid-tit-erp-editar', // edita a área erp, sem adm2
  outro: 'uid-tit-outro',
  inativo: 'uid-tit-inativo',
};
const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = { codigo: '1000000', tipo: 'P', valor: 100, saldo: 100 };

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
    await setDoc(doc(db, 'erp-titulos', '1000000'), pessoa);
    await setDoc(doc(db, 'erp-indices', 'titulos-abertos-P'), { itens: [{ codigo: '1000000' }] });
    await setDoc(doc(db, 'erp-recibos', '1000000'), { codigo: '1000000', total: 100 });
    await setDoc(doc(db, 'erp-movimentos', '1000000'), { codigo: '1000000', valor: 100 });
    await setDoc(doc(db, 'erp-saldos', '5'), { meses: {} });
    await setDoc(doc(db, 'erp-extratos', '5_1'), { conta: '5', valor: -1 });
    await setDoc(doc(db, 'erp-conciliacoes', '1000000'), { conta: '5' });
    await setDoc(doc(db, 'erp-cheques', '1000000'), { numero: '000851', documentoTitular: '12345678909' });
    await setDoc(doc(db, 'erp-orcamento', '2026'), { ano: 2026, itens: [] });
    await setDoc(doc(db, 'erp-contabilidade', '4627'), { numero: '4627', contas: ['251', '252'] });
  });
});

after(async () => env?.cleanup());

// Comercial e Estoques (2026-12-17): as mesmas regras, só adm2 lê e ninguém grava pelo cliente.
const COMERCIAL = [['erp-notas', '4525'], ['erp-notas-destinadas', '4'.repeat(44)], ['erp-pedidos', '1201'], ['erp-expedicoes', '101'], ['erp-kardex', '20509'], ['erp-contagens', '3'], ['erp-producoes', '1112']];

test('[firestore] erp-titulos: the erp area alone does not read; an active adm2 does', async () => {
  for (const [colecao, id] of [['erp-titulos', '1000000'], ['erp-indices', 'titulos-abertos-P'], ['erp-recibos', '1000000'], ['erp-movimentos', '1000000'], ['erp-saldos', '5'], ['erp-extratos', '5_1'], ['erp-conciliacoes', '1000000'], ['erp-cheques', '1000000'], ['erp-orcamento', '2026'], ['erp-contabilidade', '4627'], ...COMERCIAL]) {
    await assertSucceeds(getDoc(doc(dbAs('adm2'), colecao, id)));
    for (const quem of ['erp', 'outro', 'inativo']) await assertFails(getDoc(doc(dbAs(quem), colecao, id)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), colecao, id)));
  }
});

test('[firestore] erp-titulos: nobody writes from the client, not even adm2', async () => {
  const db = dbAs('adm2');
  await assertFails(setDoc(doc(db, 'erp-titulos', '1000000'), pessoa));
  await assertFails(updateDoc(doc(db, 'erp-titulos', '1000000'), { nome: 'X' }));
  await assertFails(setDoc(doc(db, 'erp-titulos', '12611'), pessoa));
  await assertFails(deleteDoc(doc(db, 'erp-titulos', '1000000')));
  await assertFails(setDoc(doc(db, 'erp-indices', 'titulos-abertos-P'), { itens: [] }));
  for (const [colecao, id] of [['erp-recibos', '1000000'], ['erp-movimentos', '1000000'], ['erp-saldos', '5'], ['erp-extratos', '5_1'], ['erp-conciliacoes', '1000000'], ['erp-cheques', '1000000'], ['erp-orcamento', '2026'], ['erp-contabilidade', '4627'], ...COMERCIAL]) {
    await assertFails(setDoc(doc(db, colecao, id), { x: 1 }));
    await assertFails(deleteDoc(doc(db, colecao, id)));
  }
});


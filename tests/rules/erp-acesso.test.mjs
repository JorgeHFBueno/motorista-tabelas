import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

// ERP, leitura por módulo (2026-12-23; Manuscript funcionarios.md, "Áreas da WEB"): quem tem a área do módulo ('ver' ou 'editar') lê
// o que é dele e o mínimo dos outros; a área `erp` sozinha e quem não tem área não leem nada; ninguém grava pelo cliente.
const projectId = 'demo-firebase-rules';
const [CAD, COM, EST, PRO, FIN, CON] = ['erp-cadastros', 'erp-comercial', 'erp-estoques', 'erp-producao', 'erp-financeiro', 'erp-contabil'];
const TODOS = [CAD, COM, EST, PRO, FIN, CON];
const LEITURA = [
  ['erp-catalogos', 'unidades', TODOS], ['erp-catalogos', 'contas-bancarias', TODOS], ['erp-catalogos', 'projecoes', [FIN]], ['erp-catalogos', 'regras-conciliacao', [FIN]],
  ['erp-catalogos', 'regras-conciliacao-ignorar', [FIN]], ['erp-catalogos', 'dre-financeiro', [FIN]], ['erp-catalogos', 'dre-contabil', [CON]],
  ['erp-produtos', '1', TODOS], ['erp-pessoas', '7', [CAD, COM, FIN]],
  ['erp-indices', 'pessoas-1', TODOS], ['erp-indices', 'produtos-3', TODOS], ['erp-indices', 'formulacoes', TODOS], ['erp-indices', 'estoque-0', [EST, COM, PRO]],
  ['erp-indices', 'pedidos', [COM, PRO]], ['erp-indices', 'expedicoes', [COM, PRO]], ['erp-indices', 'producoes', [COM, PRO]],
  ['erp-indices', 'titulos-abertos-P', [FIN]], ['erp-indices', 'realizado-2026', [FIN]], ['erp-indices', 'contabil-2026-01', [CON]], ['erp-indices', 'qualquer-outro', [FIN]],
  ...['titulos', 'recibos', 'movimentos', 'saldos', 'extratos', 'conciliacoes', 'cheques', 'orcamento'].map((c) => [`erp-${c}`, '1', [FIN]]),
  ['erp-contabilidade', '1', [CON]], ['erp-notas', '1', [COM, EST, FIN]], ['erp-notas-destinadas', '1', []],
  ['erp-pedidos', '1', [COM, PRO]], ['erp-expedicoes', '1', [COM, PRO]], ['erp-producoes', '1', [PRO, COM]],
  ['erp-kardex', '1', [EST, PRO]], ['erp-contagens', '1', [EST]], ['erp-historico', '1', []], ['erp-contadores', 'pessoas', null],
];
let env;
const dbAs = (uid) => env.authenticatedContext(uid).firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, areas, extra = {}) => setDoc(doc(db, 'funcionarios', uid), { nome: uid, email: `${uid}@example.com`, ativo: true, perfis: {}, areas, ...extra });
    for (const m of TODOS) { await funcionario(`${m}-ver`, { erp: 'ver', [m]: 'ver' }); await funcionario(`${m}-editar`, { erp: 'ver', [m]: 'editar' }); }
    await funcionario('so-erp', { erp: 'editar' });
    await funcionario('inativo', Object.fromEntries(TODOS.map((m) => [m, 'editar'])), { ativo: false });
    await funcionario('adm2', {}, { perfis: { adm2: true } });
    for (const [colecao, id] of LEITURA) await setDoc(doc(db, colecao, id), { x: 1 });
  });
});
after(async () => env?.cleanup());

test('[firestore] ERP: each module reads its own data and the least of the others', async () => {
  const errados = [];
  const confere = async (uid, colecao, id, pode) => {
    try { await (pode ? assertSucceeds : assertFails)(getDoc(doc(dbAs(uid), colecao, id))); } catch { errados.push(`${uid} ${pode ? 'should read' : 'should not read'} ${colecao}/${id}`); }
  };
  for (const [colecao, id, modulos] of LEITURA) {
    for (const m of TODOS) for (const nivel of ['ver', 'editar']) await confere(`${m}-${nivel}`, colecao, id, Boolean(modulos?.includes(m)));
    for (const uid of ['so-erp', 'inativo']) await confere(uid, colecao, id, false);
    await confere('adm2', colecao, id, modulos !== null);
  }
  if (errados.length) throw new Error(errados.join('\n'));
});

test('[firestore] ERP: nobody writes from the client, not even with editar in the module', async () => {
  for (const [colecao, id] of LEITURA) for (const uid of ['adm2', ...TODOS.map((m) => `${m}-editar`)]) await assertFails(setDoc(doc(dbAs(uid), colecao, id), { x: 2 }));
});

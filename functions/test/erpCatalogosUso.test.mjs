import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOGOS } from '../lib/erpCatalogos.js';
import { procurarUso, USOS } from '../lib/erpCatalogosUso.js';

function leitor({ iguais = [], cadastros = {}, listas = {}, contabil = [] } = {}) {
  const percorridas = [];
  return {
    percorridas,
    async temIgual(colecao, campo, codigo) { return iguais.includes(`${colecao}.${campo}=${codigo}`); },
    async lerCadastro(c) { return cadastros[c] ?? []; },
    async percorrer(colecao, lista, achou) { percorridas.push(`${colecao}.${lista}`); return (listas[`${colecao}.${lista}`] ?? []).some(achou); },
    async naContabilidade(p) { return contabil.includes(p); },
  };
}

test('every writable catalog says where its items are used, and only them', () => {
  assert.deepEqual(Object.keys(USOS).sort(), Object.keys(CATALOGOS).sort());
});

test('the catalog fields that point to another one exist in it', () => {
  const vistos = new Proxy({}, { get: (_, k) => { campos.push(k); return ''; } });
  let campos = [];
  for (const u of Object.values(USOS).flat()) {
    if (!('cadastro' in u) || !CATALOGOS[u.cadastro]) continue;
    campos = [];
    u.valores(vistos);
    for (const c of campos) assert.ok(c in CATALOGOS[u.cadastro].campos, `${u.cadastro}.${String(c)}`);
  }
});

test('direct use and other catalogs first; the lists only when nothing else was found', async () => {
  const a = leitor({ iguais: ['erp-pedidos.centro=4'], cadastros: { 'regras-conciliacao': [{ centro: '4' }] } });
  assert.deepEqual(await procurarUso('centros-custo', '4', a), ['pedidos', 'regras da conciliação']);
  assert.deepEqual(a.percorridas, []);
  const b = leitor({ listas: { 'erp-movimentos.rateio': [[{ centro: '1' }, { centro: '9' }]] } });
  assert.deepEqual(await procurarUso('centros-custo', '9', b), ['rateio de movimentos do banco']);
  assert.equal(b.percorridas.includes('erp-notas.rateio'), false);
  assert.deepEqual(await procurarUso('centros-custo', '99', leitor()), []);
});

test('lists of codes, DRE lines, phases and accounting balances', async () => {
  const cadastros = {
    'centros-custo': [{ codigo: '4', subcentros: '12,130', subcentrosDesativados: '7' }], 'contas-bancarias': [{ empresa: '', empresas: '1/3' }],
    'dre-financeiro': [{ linhas: [{ tipo: 'conta', codigo: '89' }, { tipo: 'linha', codigo: '5' }] }],
  };
  assert.deepEqual(await procurarUso('subcentros-custo', '7', leitor({ cadastros })), ['centros de custo']);
  assert.deepEqual(await procurarUso('subcentros-custo', '1', leitor({ cadastros })), []);
  assert.deepEqual(await procurarUso('empresas', '3', leitor({ cadastros })), ['bancos/caixa']);
  assert.deepEqual(await procurarUso('plano-contas', '89', leitor({ cadastros })), ['estrutura da DRE']);
  assert.deepEqual(await procurarUso('plano-contas', '5', leitor({ cadastros })), []);
  assert.deepEqual(await procurarUso('plano-contas', '369', leitor({ contabil: ['369'] })), ['lançamentos contábeis']);
  assert.deepEqual(await procurarUso('fases-obra', '2', leitor({ listas: { 'erp-pedidos.itens': [[{ fases: [{ pavimento: '1', fase: '2' }] }]] } })), ['itens de pedidos']);
});

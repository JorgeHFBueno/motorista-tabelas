import assert from 'node:assert/strict';
import test from 'node:test';
import { createErpBaixasService } from '../lib/erpBaixas.js';
import { areasDoCatalogo, createErpCatalogosService } from '../lib/erpCatalogos.js';
import { createErpChequesService } from '../lib/erpCheques.js';
import { createErpConciliacaoService } from '../lib/erpConciliacao.js';
import { createErpEstoqueService } from '../lib/erpEstoque.js';
import { createErpExpedicoesService } from '../lib/erpExpedicoes.js';
import { createErpMovimentosService } from '../lib/erpMovimentos.js';
import { createErpNotasService } from '../lib/erpNotas.js';
import { createErpOrcamentoService } from '../lib/erpOrcamento.js';
import { createErpPedidosService } from '../lib/erpPedidos.js';
import { createErpPessoaRevelarService, createErpPessoasService } from '../lib/erpPessoas.js';
import { createErpProducaoService } from '../lib/erpProducao.js';
import { createErpProdutosService } from '../lib/erpProdutos.js';
import { createErpTitulosService } from '../lib/erpTitulos.js';

// Acesso por módulo do ERP (2026-12-23; The Manuscript, funcionarios.md): grava quem edita a área do módulo. A loja falsa só devolve o
// funcionário: quem passa pela conferência de acesso cai em outro erro, nunca em permission-denied.
const MODULOS = ['erp-cadastros', 'erp-comercial', 'erp-estoques', 'erp-producao', 'erp-financeiro', 'erp-contabil'];
const loja = (areas, extra = {}) => ({ getEmployee: async () => ({ ativo: true, perfis: {}, areas, ...extra }) });
const negado = async (chamada) => {
  try { await chamada(); } catch (e) { return e.code === 'permission-denied'; }
  return false;
};

const SERVICOS = [
  ['baixas', createErpBaixasService, ['erp-financeiro']], ['cheques', createErpChequesService, ['erp-financeiro']],
  ['conciliacao', createErpConciliacaoService, ['erp-financeiro']], ['movimentos', createErpMovimentosService, ['erp-financeiro']],
  ['orcamento', createErpOrcamentoService, ['erp-financeiro']], ['titulos', createErpTitulosService, ['erp-financeiro']],
  ['estoque', createErpEstoqueService, ['erp-estoques']], ['producao', createErpProducaoService, ['erp-producao']],
  ['expedicoes', createErpExpedicoesService, ['erp-comercial']], ['notas', createErpNotasService, ['erp-comercial']], ['pedidos', createErpPedidosService, ['erp-comercial']],
  ['pessoas', createErpPessoasService, ['erp-cadastros']], ['produtos', createErpProdutosService, ['erp-cadastros']],
  ['revelar dado cifrado', createErpPessoaRevelarService, []],
];

for (const [nome, criar, donas] of SERVICOS) {
  test(`${nome}: only whoever edits the module (or adm2) writes, in every operation`, async () => {
    const operacoes = (areas, extra) => {
      const s = criar(loja(areas, extra));
      return typeof s === 'function' ? { gravar: s } : s;
    };
    for (const op of Object.keys(operacoes({}))) {
      for (const m of MODULOS) {
        assert.equal(await negado(() => operacoes({ [m]: 'editar' })[op]('u', {})), !donas.includes(m), `${op} with ${m} editar`);
        assert.equal(await negado(() => operacoes({ [m]: 'ver' })[op]('u', {})), true, `${op} with ${m} ver`);
      }
      assert.equal(await negado(() => operacoes({ erp: 'editar' })[op]('u', {})), true, `${op} with the erp area alone`);
      assert.equal(await negado(() => operacoes({}, { perfis: { adm2: true } })[op]('u', {})), false, `${op} with adm2`);
      assert.equal(await negado(() => operacoes(Object.fromEntries(MODULOS.map((m) => [m, 'editar'])), { ativo: false })[op]('u', {})), true, `${op} inactive`);
    }
  });
}

test('catalogs: each one is written by its module; the financeiro ones also by cadastros', async () => {
  assert.deepEqual(areasDoCatalogo('contas-bancarias'), ['erp-cadastros', 'erp-financeiro']);
  assert.deepEqual(areasDoCatalogo('projecoes'), ['erp-financeiro']);
  assert.deepEqual(areasDoCatalogo('tabelas-preco'), ['erp-comercial']);
  assert.deepEqual(areasDoCatalogo('unidades'), ['erp-cadastros']);
  for (const catalogo of ['contas-bancarias', 'projecoes', 'tabelas-preco', 'unidades']) {
    for (const m of MODULOS) {
      const n = await negado(() => createErpCatalogosService(loja({ [m]: 'editar' }))('u', { catalogo, novo: true, item: {} }));
      assert.equal(n, !areasDoCatalogo(catalogo).includes(m), `${catalogo} with ${m}`);
    }
    assert.equal(await negado(() => createErpCatalogosService(loja({ erp: 'editar' }))('u', { catalogo, novo: true, item: {} })), true);
  }
});

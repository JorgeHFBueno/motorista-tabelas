import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  conferirForm, custoDoForm, FILTRO_PRODUCAO, filtrarOps, linhasDeComponentes, linhasDeConsumo, linhasDeProducoes, painelOps, previstoDaOp, statusDoCatalogo,
  type EntradaProducao, type ProducaoErp, type ProdutoBasico,
} from '../src/features/erp/producao/producaoRegras';

const produtos = new Map<string, ProdutoBasico>([
  ['100', { codigo: '100', descricao: 'PILAR 30X30', unidade: 'PC', grupo: '5', referencia: 'P-30', custo: 50 }],
  ['10', { codigo: '10', descricao: 'CIMENTO', unidade: 'KG', grupo: '7', custo: 0.8 }],
  ['20', { codigo: '20', descricao: 'AÇO CA-50', unidade: 'KG', grupo: '7', custo: 5 }],
]);
const status = statusDoCatalogo([
  { codigo: '1', descricao: 'Finalizado', sequencia: '12', atualizaEstoque: 'true', finalizado: 'true', painel: 'false' },
  { codigo: '0', descricao: 'Aberto', sequencia: '1', atualizaEstoque: 'false', finalizado: 'false', painel: 'true' },
  { codigo: '9', descricao: '100 Ag. Projeto', sequencia: '2', atualizaEstoque: 'false', finalizado: 'false', painel: 'true' },
]);
const entrada = (codigo: string, x: Partial<EntradaProducao> = {}): EntradaProducao => ({
  codigo, empresa: '1', produto: '100', quantidade: 2, status: '1', situacao: 'normal', abertura: '2026-03-02', previsao: '', fechamento: '2026-03-05', cliente: '7', nomeCliente: 'Obra São José', pedidos: ['55'], ...x,
});
const formula = [
  { codigo: '1', descricao: 'Padrão', padrao: true, observacao: '', itens: [{ componente: '10', quantidade: 40, perda: 10, ordem: 1, porUnidade: false, arredondar: false }] },
  { codigo: '2', descricao: 'Nova', padrao: false, observacao: '', itens: [{ componente: '20', quantidade: 3, perda: 0, ordem: 1, porUnidade: false, arredondar: false }] },
];
const op = (codigo: string, x: Partial<ProducaoErp> = {}): ProducaoErp => ({
  codigo, empresa: '1', cliente: '7', produto: '100', formulacao: '1', quantidade: 2, status: '1', situacao: 'normal', abertura: '2026-03-02', fechamento: '2026-03-05', estoqueAtualizado: true,
  tipoEstoqueProduto: '1', tipoEstoqueComponentes: '1', componentes: [{ produto: '10', quantidade: 90, custoMedio: 1 }], pedidos: [{ pedido: '55', item: 1 }], ...x,
});

test('Consulta de Produções: opens on Normal and filters by order, client, product, status 0 and period', () => {
  const ops = [entrada('3', { status: '0', fechamento: '', pedidos: [] }), entrada('2', { situacao: 'cancelada' }), entrada('1')];
  const ids = (f: Partial<typeof FILTRO_PRODUCAO>) => filtrarOps(ops, produtos, { ...FILTRO_PRODUCAO, ...f }).map((o) => o.codigo);
  assert.deepEqual(ids({}), ['3', '1']);
  assert.deepEqual(ids({ situacao: 'ambas', pedido: '55' }), ['2', '1']);
  assert.deepEqual(ids({ status: '0' }), ['3']);
  assert.deepEqual(ids({ cliente: 'sao jose', produto: 'pilar' }), ['3', '1']);
  assert.deepEqual(ids({ produto: '10' }), [], 'a code matches exactly');
  assert.deepEqual(ids({ periodo: 'fechamento', de: '2026-03-01' }), ['1'], 'an empty date is out of any period');
});

test('Painel: open OPs only, one column per panel status in the order of the catalog', () => {
  const p = painelOps([entrada('3', { status: '0', fechamento: '' }), entrada('1'), entrada('2', { status: '9', situacao: 'cancelada' })], status, '', '2026-03-12');
  assert.equal(p.total, 1);
  assert.deepEqual(p.colunas.map((c) => [c.status.descricao, c.cartoes.length, c.quantidade]), [['Aberto', 1, 2], ['100 Ag. Projeto', 0, 0]]);
  assert.equal(p.colunas[0].cartoes[0].dias, 10);
});

test('Previsto: the formula of the OP with its loss; the default only when the OP has none', () => {
  assert.deepEqual([...previstoDaOp(op('1'), formula)], [['10', 88]]);
  assert.deepEqual([...previstoDaOp(op('1', { formulacao: '2' }), formula)], [['20', 6]]);
  assert.deepEqual([...previstoDaOp(op('1', { formulacao: undefined }), formula)], [['10', 88]]);
  assert.equal(previstoDaOp(op('1', { formulacao: '99' }), formula).size, 0, 'a formula that no longer exists has no forecast');
});

test('Relatórios: analytical, synthetic, component summary, formula costs and consumption', () => {
  const ops = [op('2', { quantidade: 1, componentes: [{ produto: '10', quantidade: 50, custoMedio: 1 }, { produto: '20', quantidade: 2, custoMedio: 5 }] }), op('1'), op('3', { situacao: 'cancelada', estoqueAtualizado: false })];
  const f = { situacao: 'normal', analise: 'analitica' };
  assert.deepEqual(linhasDeProducoes(ops, produtos, status, f).map((l) => [l.numero, l.status, l.custo]), [[1, 'Finalizado', 90], [2, 'Finalizado', 60]]);
  assert.deepEqual(linhasDeProducoes(ops, produtos, status, { ...f, analise: 'sintetica' }).map((l) => [l.produto, l.ops, l.quantidade, l.custo]), [['100 - PILAR 30X30', 2, 3, 150]]);
  assert.deepEqual(linhasDeProducoes(ops, produtos, status, { ...f, resumo_componentes: 'true' }).map((l) => [l.produto, l.quantidade]), [['10 - CIMENTO', 140], ['20 - AÇO CA-50', 2]]);
  assert.equal(linhasDeProducoes(ops, produtos, status, { ...f, referencia: 'p-30', grupo: '5' }).length, 2);
  assert.deepEqual(linhasDeComponentes([{ codigo: '100', formulacoes: formula }], produtos, new Map([['10', 1]]), { tipo_custo: 'medio' }).map((l) => [l.componente, l.custo_unit, l.custo]), [['10 - CIMENTO', 1, 44]]);
  const consumo = linhasDeConsumo(ops, new Map([['100', formula]]), produtos);
  assert.deepEqual(consumo.map((l) => [l.componente, l.previsto, l.real, l.valor_diferenca]), [['20 - AÇO CA-50', 0, 2, 10], ['10 - CIMENTO', 132, 140, 8]]);
});

test('Lançamento de Produção: what is missing before sending, and the cost at the average of the company', () => {
  const c = (quantidade: string) => ({ chave: 'a', produto: '10', quantidade, previsto: null });
  const f = { empresa: '1', produto: '100', quantidade: '1.234,5', componentes: [c('2,5')], gradeVelha: false };
  assert.equal(conferirForm(f), '');
  assert.equal(conferirForm({ ...f, componentes: [c('0')] }), '', 'zero is allowed: the component was not used');
  assert.match(conferirForm({ ...f, quantidade: '0' }), /quantidade a produzir/);
  assert.match(conferirForm({ ...f, componentes: [c('1'), c('')] }), /Componente 2/);
  assert.match(conferirForm({ ...f, gradeVelha: true }), /Carregar Componentes de novo/);
  assert.equal(custoDoForm([c('2,5'), { ...c('4'), produto: '99' }], new Map([['10', { custoMedio: 3 }]])), 7.5);
});

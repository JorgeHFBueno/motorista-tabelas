import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EU_ID, LIMITE_EM_ANDAMENTO, agruparPorStatus, aplicarMudanca, criarPedido, emAndamentoDe, filtrarPedidos, ordenarPedidos, pedidosDeExemplo,
  linkCotacao, mostraCotacao, podeAbrirPedido, podeCancelar, situacaoPrazo, somarDias, validarNovoPedido, type NovoPedido, type Pedido,
} from '../src/features/testes/pedidos-compra/pedidosCompra';
import { COTACOES } from '../src/features/testes/cotacoes/dadosCotacoes';

// /testes/pedidos-compra (2026-12-10): regras do protótipo dos pedidos de compra.
const hoje = '2026-12-10';
const agora = `${hoje}T09:30`;
const eu = { id: EU_ID, nome: 'Teste', setor: 'Você' };
const novo = (extra: Partial<NovoPedido> = {}): NovoPedido =>
  ({ item: 'Luva', quantidade: 2, unidade: 'par', detalhes: '', destino: 'Oficina', prioridadeSugerida: 'normal', precisaAte: '2026-12-15', ...extra });
const base = (extra: Partial<Pedido> = {}): Pedido => ({
  id: 'PC-0001', item: 'Luva', quantidade: 1, unidade: 'un', detalhes: '', destino: 'Oficina', solicitante: eu, criadoEm: `${hoje}T08:00`,
  prioridadeSugerida: 'alta', precisaAte: '2026-12-20', prioridade: null, prazoPrevisto: null, status: 'aberto', historico: [], ...extra,
});

test('pedidos-compra: the sample leaves one free slot in Meus pedidos', () => {
  const ps = pedidosDeExemplo(hoje, eu);
  assert.equal(emAndamentoDe(ps, EU_ID), LIMITE_EM_ANDAMENTO - 1);
  assert.equal(new Set(ps.map((p) => p.id)).size, ps.length);
});

test('pedidos-compra: at most 3 in progress per person; delivered and denied free the slot', () => {
  let ps = pedidosDeExemplo(hoje, eu);
  const r = criarPedido(ps, novo(), eu, agora);
  assert.ok(!('erro' in r));
  assert.equal(r.status, 'aberto');
  assert.equal(r.id, 'PC-0247');
  ps = [...ps, r];
  assert.equal(podeAbrirPedido(ps, EU_ID), false);
  assert.match((criarPedido(ps, novo(), eu, agora) as { erro: string }).erro, /3 pedidos em andamento/);
  ps = ps.map((p) => (p.id === r.id ? { ...p, status: 'negado' as const } : p));
  assert.equal(podeAbrirPedido(ps, EU_ID), true);
});

test('pedidos-compra: the form needs item, quantity, destination and a date not in the past', () => {
  assert.equal(validarNovoPedido(novo(), hoje), null);
  assert.match(validarNovoPedido(novo({ item: ' ' }), hoje)!, /item/);
  assert.match(validarNovoPedido(novo({ quantidade: 0 }), hoje)!, /quantidade/);
  assert.match(validarNovoPedido(novo({ destino: '' }), hoje)!, /onde/);
  assert.match(validarNovoPedido(novo({ precisaAte: '' }), hoje)!, /até quando/);
  assert.match(validarNovoPedido(novo({ precisaAte: '2026-12-09' }), hoje)!, /passado/);
  assert.equal(validarNovoPedido(novo({ precisaAte: hoje }), hoje), null);
});

test('pedidos-compra: approving without a decision takes the suggestion and records it', () => {
  const r = aplicarMudanca(base(), { tipo: 'aprovar' }, 'Compras', agora) as Pedido;
  assert.equal(r.status, 'aprovado');
  assert.equal(r.prioridade, 'alta');
  assert.equal(r.prazoPrevisto, '2026-12-20');
  assert.match(r.historico.at(-1)!.texto, /assumiu a sugestão: prioridade alta e prazo 20\/12/);
  const definido = aplicarMudanca(base({ prioridade: 'baixa', prazoPrevisto: '2026-12-30' }), { tipo: 'aprovar' }, 'Compras', agora) as Pedido;
  assert.equal(definido.prioridade, 'baixa');
  assert.equal(definido.historico.at(-1)!.texto, 'Aprovou');
});

test('pedidos-compra: denying needs a reason; leaving Negado clears it', () => {
  assert.ok('erro' in aplicarMudanca(base(), { tipo: 'negar', motivo: '  ' }, 'Compras', agora));
  const negado = aplicarMudanca(base(), { tipo: 'negar', motivo: 'Tem no almoxarifado' }, 'Compras', agora) as Pedido;
  assert.equal(negado.status, 'negado');
  assert.equal(negado.motivo, 'Tem no almoxarifado');
  const volta = aplicarMudanca(negado, { tipo: 'status', status: 'em_analise' }, 'Compras', agora) as Pedido;
  assert.equal(volta.motivo, undefined);
  assert.equal(volta.historico.length, 2);
});

test('pedidos-compra: unchanged values do not add history', () => {
  const p = base({ prioridade: 'alta' });
  assert.equal(aplicarMudanca(p, { tipo: 'prioridade', prioridade: 'alta' }, 'Compras', agora), p);
  assert.equal(aplicarMudanca(p, { tipo: 'status', status: 'aberto' }, 'Compras', agora), p);
});

test('pedidos-compra: deadline alerts', () => {
  assert.equal(situacaoPrazo(base({ precisaAte: '2026-12-09' }), hoje), 'atrasado');
  assert.equal(situacaoPrazo(base({ prazoPrevisto: '2026-12-25' }), hoje), 'depois');
  assert.equal(situacaoPrazo(base({ precisaAte: '2026-12-12' }), hoje), 'apertado');
  assert.equal(situacaoPrazo(base(), hoje), null);
  assert.equal(situacaoPrazo(base({ precisaAte: '2026-12-01', status: 'entregue' }), hoje), null);
});

test('pedidos-compra: order by effective priority, then effective date; groups follow the flow', () => {
  const a = base({ id: 'A', prioridadeSugerida: 'urgente', prioridade: 'baixa' });
  const b = base({ id: 'B', prioridadeSugerida: 'normal', precisaAte: '2026-12-30' });
  const c = base({ id: 'C', prioridadeSugerida: 'normal', precisaAte: '2026-12-11' });
  assert.deepEqual(ordenarPedidos([a, b, c]).map((p) => p.id), ['C', 'B', 'A']);
  assert.deepEqual(agruparPorStatus([a]).map((g) => g.status), ['aberto', 'em_analise', 'aprovado', 'pedido', 'entregue', 'negado']);
});

test('pedidos-compra: only the requester cancels, and only while Aberto', () => {
  assert.equal(podeCancelar(base(), EU_ID), true);
  assert.equal(podeCancelar(base({ status: 'em_analise' }), EU_ID), false);
  assert.equal(podeCancelar(base(), 'outra'), false);
});

test('pedidos-compra: search ignores accents and matches every word', () => {
  const ps = [base({ id: 'X', item: 'Óleo hidráulico' }), base({ id: 'Y', item: 'Luva', destino: 'Obra Alegria' })];
  assert.deepEqual(filtrarPedidos(ps, 'oleo').map((p) => p.id), ['X']);
  assert.deepEqual(filtrarPedidos(ps, 'luva alegria').map((p) => p.id), ['Y']);
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
});

test('pedidos-compra: the quote shows from Aprovado on and links to Cotações', () => {
  assert.deepEqual((['aberto', 'em_analise', 'aprovado', 'pedido', 'entregue', 'negado'] as const).map((status) => mostraCotacao(base({ status }))),
    [false, false, true, true, true, false]);
  assert.equal(linkCotacao('COT-0418'), '/testes/cotacoes?cotacao=COT-0418');
  assert.equal(linkCotacao('COT-0418', true), '/testes/cotacoes?cotacao=COT-0418&aba=conversas');
  const ligados = pedidosDeExemplo(hoje, eu).filter((p) => p.cotacao);
  assert.equal(ligados.length, 3);
  for (const p of ligados) {
    assert.ok(COTACOES.some((c) => c.id === p.cotacao), `${p.cotacao} existe em dadosCotacoes`);
    assert.ok(mostraCotacao(p));
  }
});

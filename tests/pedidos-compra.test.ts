import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  LIMITE_EM_ANDAMENTO, agruparPorStatus, aplicarMudanca, camposEditaveis, codigo, filtrarPedidos, linkCotacao, mostraCotacao, novoPedido,
  ordenarPedidos, pedidoDoDocumento, pendencias, podeAbrirPedido, podeCancelar, alterarMeuPedido, formDoPedido, podeAlterar, situacaoPrazo, sugestoesDestino, validarNovoPedido,
  type NovoPedido, type Pedido,
} from '../src/features/compras/pedidos/pedidosCompra';
import { fornecedorDoFriday, instanteFriday, mapearQuadro, prioridadeDoFriday, statusDoFriday } from '../tools/importar-pedidos-compra/mapeamento';

// Compras › Pedidos de compra (/compras/pedidos; The Manuscript, compras-pedidos.md): regras do pedido e da importação do Friday.
const hoje = '2026-12-10';
const agora = `${hoje}T09:30`;
const eu = { id: 'uid-eu', nome: 'Teste' };
const novo = (extra: Partial<NovoPedido> = {}): NovoPedido =>
  ({ item: 'Luva', quantidade: 2, unidade: 'par', detalhes: '', destino: 'Oficina', prioridadeSugerida: 'normal', precisaAte: '2026-12-15', ...extra });
const base = (extra: Partial<Pedido> = {}): Pedido => ({
  id: '1', numero: 1, item: 'Luva', quantidade: 1, unidade: 'un', detalhes: '', destino: 'Oficina', fornecedor: '', solicitante: eu,
  criadoEm: `${hoje}T08:00`, criadoPor: eu.id, prioridadeSugerida: 'alta', precisaAte: '2026-12-20', prioridade: null, prazoPrevisto: null,
  status: 'aberto', motivo: null, cotacao: null, historico: [], origem: null, checklist: null, ...extra,
});

test('pedidos-compra: the code is PC and four digits', () => {
  assert.equal(codigo({ numero: 7 }), 'PC-0007');
  assert.equal(codigo({ numero: 12345 }), 'PC-12345');
});

test('pedidos-compra: at most 3 in progress per person; delivered and denied free the slot', () => {
  const meus = [base({ id: '1' }), base({ id: '2', status: 'pedido' }), base({ id: '3', status: 'entregue' })];
  const r = novoPedido(meus, novo(), eu, agora);
  assert.ok(!('erro' in r));
  assert.equal(r.status, 'aberto');
  assert.deepEqual(r.solicitante, eu);
  assert.equal(r.criadoPor, eu.id);
  assert.equal(r.historico.length, 1);
  const cheio = [...meus, base({ id: '4', status: 'em_analise' })];
  assert.equal(podeAbrirPedido(cheio, eu.id), false);
  assert.match((novoPedido(cheio, novo(), eu, agora) as { erro: string }).erro, new RegExp(`${LIMITE_EM_ANDAMENTO} pedidos em andamento`));
  // Quem edita a área Compras não tem limite (2026-12-18), mas o formulário continua conferido.
  assert.ok(!('erro' in novoPedido(cheio, novo(), eu, agora, null, true)));
  assert.ok('erro' in novoPedido(cheio, novo({ item: ' ' }), eu, agora, null, true));
  assert.match(readFileSync('src/features/compras/pedidos/PedidosCompraPage.tsx', 'utf8'), /novoPedido\(meus, n, \{ id: uid, nome \}, agoraBrasilia\(\), null, veCompras\)/);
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
  const semData = aplicarMudanca(base({ precisaAte: null }), { tipo: 'aprovar' }, 'Compras', agora) as Pedido;
  assert.equal(semData.prazoPrevisto, null);
  assert.equal(semData.historico.at(-1)!.texto, 'Aprovou (assumiu a sugestão: prioridade alta)');
});

test('pedidos-compra: denying needs a reason; leaving Negado clears it', () => {
  assert.ok('erro' in aplicarMudanca(base(), { tipo: 'negar', motivo: '  ' }, 'Compras', agora));
  const negado = aplicarMudanca(base(), { tipo: 'negar', motivo: 'Tem no almoxarifado' }, 'Compras', agora) as Pedido;
  assert.equal(negado.status, 'negado');
  assert.equal(negado.motivo, 'Tem no almoxarifado');
  const volta = aplicarMudanca(negado, { tipo: 'status', status: 'em_analise' }, 'Compras', agora) as Pedido;
  assert.equal(volta.motivo, null);
  assert.equal(volta.historico.length, 2);
});

test('pedidos-compra: unchanged values do not add history', () => {
  const p = base({ prioridade: 'alta' });
  assert.equal(aplicarMudanca(p, { tipo: 'prioridade', prioridade: 'alta' }, 'Compras', agora), p);
  assert.equal(aplicarMudanca(p, { tipo: 'status', status: 'aberto' }, 'Compras', agora), p);
  assert.equal(aplicarMudanca(p, { tipo: 'dados', dados: { item: ' Luva ', quantidade: 1 } }, 'Compras', agora), p);
});

test('pedidos-compra: missing data from the Friday is flagged and completed by Compras', () => {
  const vindo = base({ solicitante: null, quantidade: null, destino: '', precisaAte: null, criadoPor: null });
  assert.deepEqual(pendencias(vindo), ['quem pediu', 'quantidade', 'onde vai usar', 'data de que precisa']);
  assert.deepEqual(pendencias(base()), []);
  const r = aplicarMudanca(vindo, { tipo: 'dados', dados: { quantidade: 4, unidade: 'un', destino: 'Obra X', precisaAte: '2026-12-30', solicitanteNome: 'Brayan' } }, 'Compras', agora) as Pedido;
  assert.deepEqual(pendencias(r), []);
  assert.deepEqual(r.solicitante, { id: null, nome: 'Brayan' });
  assert.equal(r.historico.at(-1)!.texto, 'Completou ou corrigiu: onde vai usar, quantidade, data de que precisa, quem pediu');
  // Quem pediu ligado a uma pessoa não troca pelo nome; item vazio e quantidade zero não passam.
  const ligado = base();
  assert.equal(aplicarMudanca(ligado, { tipo: 'dados', dados: { solicitanteNome: 'Outro' } }, 'Compras', agora), ligado);
  assert.ok('erro' in aplicarMudanca(base(), { tipo: 'dados', dados: { item: ' ' } }, 'Compras', agora));
  assert.ok('erro' in aplicarMudanca(base(), { tipo: 'dados', dados: { quantidade: 0 } }, 'Compras', agora));
});

test('pedidos-compra: deadline alerts; no date, no alert', () => {
  assert.equal(situacaoPrazo(base({ precisaAte: '2026-12-09' }), hoje), 'atrasado');
  assert.equal(situacaoPrazo(base({ prazoPrevisto: '2026-12-25' }), hoje), 'depois');
  assert.equal(situacaoPrazo(base({ precisaAte: '2026-12-12' }), hoje), 'apertado');
  assert.equal(situacaoPrazo(base(), hoje), null);
  assert.equal(situacaoPrazo(base({ precisaAte: null }), hoje), null);
  assert.equal(situacaoPrazo(base({ precisaAte: '2026-12-01', status: 'entregue' }), hoje), null);
});

test('pedidos-compra: in progress by priority then date (no date last); finished ones newest first', () => {
  const a = base({ id: 'A', prioridadeSugerida: 'urgente', prioridade: 'baixa' });
  const b = base({ id: 'B', prioridadeSugerida: 'normal', precisaAte: '2026-12-30' });
  const c = base({ id: 'C', prioridadeSugerida: 'normal', precisaAte: '2026-12-11' });
  const d = base({ id: 'D', prioridadeSugerida: 'normal', precisaAte: null });
  assert.deepEqual(ordenarPedidos([d, a, b, c]).map((p) => p.id), ['C', 'B', 'D', 'A']);
  const grupos = agruparPorStatus([
    base({ id: 'E1', numero: 1, status: 'entregue', criadoEm: '2026-10-01T08:00' }), base({ id: 'E2', numero: 2, status: 'entregue', criadoEm: '2026-12-01T08:00' }),
  ]);
  assert.deepEqual(grupos.map((g) => g.status), ['aberto', 'em_analise', 'aprovado', 'pedido', 'entregue', 'negado']);
  assert.deepEqual(grupos[4].pedidos.map((p) => p.id), ['E2', 'E1']);
});

test('pedidos-compra: only the requester cancels, and only while Aberto', () => {
  assert.equal(podeCancelar(base(), eu.id), true);
  assert.equal(podeCancelar(base({ status: 'em_analise' }), eu.id), false);
  assert.equal(podeCancelar(base(), 'outra'), false);
  assert.equal(podeCancelar(base({ solicitante: null }), eu.id), false);
});

test('pedidos-compra: search ignores accents and matches code, supplier and every word', () => {
  const ps = [base({ id: 'X', numero: 12, item: 'Óleo hidráulico', fornecedor: 'LUBRITEC' }), base({ id: 'Y', item: 'Luva', destino: 'Obra Alegria' })];
  assert.deepEqual(filtrarPedidos(ps, 'oleo').map((p) => p.id), ['X']);
  assert.deepEqual(filtrarPedidos(ps, 'lubritec').map((p) => p.id), ['X']);
  assert.deepEqual(filtrarPedidos(ps, 'pc-0012').map((p) => p.id), ['X']);
  assert.deepEqual(filtrarPedidos(ps, 'luva alegria').map((p) => p.id), ['Y']);
  assert.deepEqual(sugestoesDestino([base({ destino: 'B' }), base({ destino: 'A' }), base({ destino: 'B' }), base({ destino: ' ' })]), ['B', 'A']);
});

test('pedidos-compra: the quote shows from Aprovado on and links to Cotações', () => {
  assert.deepEqual((['aberto', 'em_analise', 'aprovado', 'pedido', 'entregue', 'negado'] as const).map((status) => mostraCotacao(base({ status }))),
    [false, false, true, true, true, false]);
  assert.equal(linkCotacao('COT-0418'), '/compras/cotacoes?cotacao=COT-0418');
  assert.equal(linkCotacao('COT-0418', true), '/compras/cotacoes?cotacao=COT-0418&aba=conversas');
});

test('pedidos-compra: a document becomes a request without breaking on missing fields; saving keeps number and origin out', () => {
  const p = pedidoDoDocumento('5', { item: 'Cimento', status: 'nada', prioridade: 'xx', quantidade: 'dez', solicitante: { id: 'u', nome: '' }, historico: [{ em: 'a', quem: 'b', texto: 'c' }, null] });
  assert.equal(p.numero, 5);
  assert.equal(p.status, 'aberto');
  assert.equal(p.prioridade, null);
  assert.equal(p.prioridadeSugerida, 'normal');
  assert.equal(p.quantidade, null);
  assert.equal(p.solicitante, null);
  assert.equal(p.historico.length, 1);
  const campos = Object.keys(camposEditaveis(base()));
  for (const fixo of ['numero', 'criadoEm', 'criadoPor', 'origem', 'id']) assert.ok(!campos.includes(fixo), fixo);
});

// ---------------------------------------------------------------- importação do Friday

test('importação: Friday statuses, priorities, suppliers and times', () => {
  assert.equal(statusDoFriday('Aguard. chegada', 'Em cotação'), 'pedido');
  assert.equal(statusDoFriday('Finalizado / Recebido', ''), 'entregue');
  assert.equal(statusDoFriday('Em cotação', ''), 'aprovado');
  assert.equal(statusDoFriday('À comprar', ''), 'aprovado');
  assert.equal(statusDoFriday('Parado', ''), 'em_analise');
  assert.equal(statusDoFriday('', 'Finalizado / Recebido DEZEMBRO'), 'entregue');
  assert.equal(statusDoFriday('', 'Em cotação'), 'aprovado');
  assert.equal(statusDoFriday('', 'Outro'), 'aberto');
  assert.deepEqual(['Alta', 'Urgente', 'Média', 'Baixa', ''].map(prioridadeDoFriday), ['alta', 'urgente', 'normal', 'baixa', null]);
  assert.equal(fornecedorDoFriday('COTAÇÃO'), '');
  assert.equal(fornecedorDoFriday('cotar'), '');
  assert.equal(fornecedorDoFriday(' COPARE '), 'COPARE');
  assert.equal(instanteFriday('2026-12-16 15:15:13'), '2026-12-16T15:15');
  assert.equal(instanteFriday(null), null);
});

test('importação: numbers by creation, skips trash and copies, keeps archived as history, flags what is missing', () => {
  const C = { pessoa: 1, desc: 2, status: 3, pri: 4 };
  const colunas = [
    { id: C.pessoa, titulo: 'Pessoa', tipo: 'pessoa' }, { id: C.desc, titulo: 'Descrição', tipo: 'texto' },
    { id: C.status, titulo: 'Status', tipo: 'status', config: JSON.stringify({ rotulos: [{ id: '1', texto: 'Aguard. chegada' }, { id: '2', texto: 'Finalizado / Recebido' }] }) },
    { id: C.pri, titulo: 'Prioridade', tipo: 'status', config: { rotulos: [{ id: '3', texto: 'Média' }] } },
  ];
  const v = (x: Record<number, unknown>) => JSON.stringify(Object.fromEntries(Object.entries(x)));
  const { pedidos, fora } = mapearQuadro({
    colunas, grupos: [{ id: 10, nome: 'Aguardando Chegada' }, { id: 11, nome: 'Finalizado / Recebido OUTUBRO' }],
    itens: [
      { id: 100, grupo_id: 10, nome: 'ÓLEOS', criado_em: '2026-12-16 13:55:14', criado_por: 'comprador', valores: v({ [C.status]: '1', [C.desc]: 'LUBRITEC', [C.pri]: '3', [C.pessoa]: ['comprador', 'BRAYAN_M.L'] }) },
      { id: 101, grupo_id: 11, nome: 'PNEUS', criado_em: '2026-10-01 08:00:00', arquivado_em: '2026-11-09 16:03:33', valores: v({ [C.status]: '2', [C.desc]: 'COTAÇÃO', [C.pessoa]: ['comprador'] }) },
      { id: 102, grupo_id: 11, nome: 'PNEUS (cópia)', criado_em: '2026-12-04 16:47:33', arquivado_em: '2026-12-04 16:48:00', valores: v({ [C.status]: '2' }) },
      { id: 103, grupo_id: 10, nome: 'LIXO', criado_em: '2026-11-01 08:00:00', excluido_em: '2026-11-02 08:00:00', valores: null },
      { id: 104, grupo_id: 10, nome: 'SÓ CÓPIA (cópia)', criado_em: '2026-11-03 08:00:00', valores: v({}) },
    ],
    atualizacoes: [{ item_id: 100, usuario_id: 'comprador', texto: '﻿Chega @{BRAYAN_M.L} quarta', criado_em: '2026-12-16 14:00:00' }],
    nomes: { comprador: 'Guilherme', 'BRAYAN_M.L': 'Brayan' }, compradores: ['comprador'], agora: '2026-12-16T16:00',
  });
  assert.deepEqual(pedidos.map((p) => [p.numero, p.item, p.status]), [[1, 'PNEUS', 'entregue'], [2, 'SÓ CÓPIA', 'pedido'], [3, 'ÓLEOS', 'pedido']]);
  assert.deepEqual(fora.map((f) => [f.item, f.motivo]), [[103, 'na lixeira do Friday'], [102, 'cópia de um item que existe']]);
  const [pneus, , oleos] = pedidos;
  assert.equal(pneus.solicitante, null);
  assert.equal(pneus.fornecedor, '');
  assert.equal(pneus.prioridade, null);
  assert.equal(pneus.prioridadeSugerida, 'normal');
  assert.deepEqual(pneus.origem, { fridayItem: 101, fridayGrupo: 'Finalizado / Recebido OUTUBRO', fridayStatus: 'Finalizado / Recebido', arquivado: true });
  assert.deepEqual(oleos.solicitante, { id: 'BRAYAN_M.L', nome: 'Brayan' });
  assert.equal(oleos.fornecedor, 'LUBRITEC');
  assert.equal(oleos.prioridade, 'normal');
  assert.equal(oleos.criadoEm, '2026-12-16T13:55');
  assert.deepEqual(oleos.historico.map((e) => [e.quem, e.texto]), [
    ['Guilherme', 'Aberto no quadro de Compras do Friday'],
    ['Guilherme', 'Comentário no Friday: Chega @Brayan quarta'],
    ['Importação do Friday', 'Importado do quadro de Compras: grupo "Aguardando Chegada", status "Aguard. chegada", prioridade "Média"'],
  ]);
  assert.deepEqual(pendencias({ ...oleos, id: '3' }), ['quantidade', 'onde vai usar', 'data de que precisa']);
});

test('pedidos-compra: a request from a checklist damage skips the limit and does not count in it (2026-12-17)', () => {
  const ligacao = { id: 'chk-1', itemId: 'pneus', item: 'Pneus', fotos: ['checklists-v2/chk-1/pneus_1.jpg'] };
  const cheio = [base({ id: '1' }), base({ id: '2' }), base({ id: '3' })];
  assert.equal(podeAbrirPedido(cheio, eu.id), false);
  const r = novoPedido(cheio, novo(), eu, agora, ligacao);
  assert.ok(!('erro' in r));
  assert.deepEqual(r.checklist, ligacao);
  assert.match(r.historico[0].texto, /avaria do checklist \(Pneus\)/);
  const comChecklist = [base({ id: '1' }), base({ id: '2' }), base({ id: '3', checklist: ligacao })];
  assert.equal(podeAbrirPedido(comChecklist, eu.id), true, 'the checklist one does not count');
  assert.equal((novoPedido([], novo(), eu, agora) as Pedido).checklist, null);
  assert.deepEqual(pedidoDoDocumento('9', { numero: 9, checklist: ligacao }).checklist, ligacao);
  assert.equal(pedidoDoDocumento('9', { numero: 9 }).checklist, null);
});

test('pedidos-compra: the requester changes its own request until it is approved, and the history says what changed (2026-12-21)', () => {
  assert.equal(podeAlterar(base(), eu.id), true);
  assert.equal(podeAlterar(base({ status: 'em_analise' }), eu.id), true);
  for (const status of ['aprovado', 'pedido', 'entregue', 'negado'] as const) assert.equal(podeAlterar(base({ status }), eu.id), false, status);
  assert.equal(podeAlterar(base(), 'outra'), false);
  const p = base({ quantidade: 1, unidade: 'un', precisaAte: '2026-12-20' });
  assert.equal(alterarMeuPedido(p, formDoPedido(p), 'Teste', agora), p);
  const r = alterarMeuPedido(p, { ...formDoPedido(p), quantidade: 3, unidade: 'cx', precisaAte: '2026-12-28', prioridadeSugerida: 'urgente', destino: 'Fábrica' }, 'Teste', agora) as Pedido;
  assert.equal(r.quantidade, 3);
  assert.equal(r.unidade, 'cx');
  assert.equal(r.historico.length, p.historico.length + 1);
  assert.deepEqual(r.historico.at(-1), { em: agora, quem: 'Teste', texto: 'Alterou o pedido: quantidade: 1 un → 3 cx; onde vai usar: Oficina → Fábrica; prioridade sugerida: Alta → Urgente; data de que precisa: 20/12 → 28/12' });
  assert.equal(r.prioridade, null);
  // A data que já passou fica se não for mexida; mudar para o passado não pode; o formulário continua conferido.
  const antigo = base({ precisaAte: '2026-12-01' });
  assert.ok(!('erro' in alterarMeuPedido(antigo, { ...formDoPedido(antigo), item: 'Outra' }, 'Teste', agora)));
  assert.match((alterarMeuPedido(p, { ...formDoPedido(p), precisaAte: '2026-12-09' }, 'Teste', agora) as { erro: string }).erro, /passado/);
  assert.ok('erro' in alterarMeuPedido(p, { ...formDoPedido(p), destino: ' ' }, 'Teste', agora));
  // Importado sem quantidade e sem data: o formulário começa com 1 e a data vazia, para completar.
  const importado = base({ quantidade: null, unidade: '', precisaAte: null });
  assert.deepEqual([formDoPedido(importado).quantidade, formDoPedido(importado).unidade, formDoPedido(importado).precisaAte], [1, 'un', '']);
});

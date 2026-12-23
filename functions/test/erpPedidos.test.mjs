import assert from 'node:assert/strict';
import test from 'node:test';
import { createErpPedidosService, montarPedido } from '../lib/erpPedidos.js';

// Pedidos do ERP: a conferência, a alteração que guarda o que a tela não mostra, as saídas presas, o status, o cancelamento e a exclusão.
const mapa = (o) => new Map(Object.entries(o).map(([codigo, x]) => [codigo, { codigo, ...x }]));
const CAT = {
  empresas: mapa({ 1: {}, 2: {} }), vendedores: mapa({ 5: {} }), naturezas: mapa({ 32: {} }), centros: mapa({ 1: { descricao: 'ADM' }, 4: { descricao: 'OBRAS', subcentros: '183,184' } }),
  subcentros: mapa({ 183: {}, 184: {} }), condicoes: mapa({ 3: {} }), contas: mapa({ 9: {} }), fases: mapa({ 1: {}, 8: {} }),
  status: mapa({ 0: { descricao: '02-Aberto' }, 2: { descricao: 'Finalizado' }, 9: { descricao: '01-Orçamento', posteriores: ['0'] } }),
};
const HOJE = '2026-12-23';
const novo = (x) => ({ empresa: '1', tipo: 'V', status: '0', cliente: '7', data: HOJE, itens: [{ produto: '10', quantidade: 3, valorUnitario: 10.555 }], pagamentos: [], ...x });
const linhaItem = (x) => ({ item: 1, produto: '10', quantidade: 10, valorUnitario: 2, valorTotal: 20, entregue: 0, faturado: 0, ...x });
const doElevor = (x) => ({
  codigo: '882', numero: '882', tipo: 'V', status: '0', situacao: 'normal', data: '2026-02-10', valor: 20, empresa: '1', cliente: '7', itens: [linhaItem()], pagamentos: [], interacoes: [], importadoEm: 'x', ...x,
});

function montar({ pedidos = {}, ops = [], cargas = [], notas = [] } = {}) {
  const e = { pedidos: structuredClone(pedidos), indice: Object.values(pedidos).map((p) => ({ codigo: p.codigo, nomeCliente: 'Cliente Sete' })), contador: null, historico: [] };
  const transacao = async (fn) => {
    const pend = []; let gravou = false;
    const ler = async (v) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(v ?? null); };
    const grava = (f) => { gravou = true; pend.push(f); };
    const r = await fn({
      lerPedido: (c) => ler(e.pedidos[c]), lerIndice: () => ler(e.indice), lerContador: () => ler(e.contador), lerPessoa: (c) => ler(['7', '8'].includes(c) ? { nome: 'Cliente Sete' } : null),
      produtosQueFaltam: (l) => ler(l.filter((c) => !['10', '11'].includes(c))), opsDoPedido: () => ler(ops), cargasDoPedido: () => ler(cargas), temNota: (c) => ler(notas.includes(c)),
      gravarPedido: (p) => grava(() => { e.pedidos[p.codigo] = structuredClone(p); }), apagarPedido: (c) => grava(() => { delete e.pedidos[c]; }), gravarIndice: (i) => grava(() => { e.indice = structuredClone(i); }),
      gravarContador: (n) => grava(() => { e.contador = n; }), gravarHistorico: (x) => grava(() => e.historico.push(x)),
    });
    for (const f of pend) f();
    return r;
  };
  const getEmployee = async (uid) => ({ adm: { ativo: true, perfis: { adm2: true }, nome: 'Ana' }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } })[uid];
  return { e, s: createErpPedidosService({ getEmployee, catalogos: async () => CAT, transacao }, () => `${HOJE}T10:20:30`) };
}
const recusa = (p, re) => assert.rejects(p, (x) => { assert.match(x.message, re); return true; });
const problema = (x, antes = null) => { const r = montarPedido(novo(x), CAT, antes, HOJE); return typeof r === 'string' ? r : 'ok'; };

test('pedido: what is checked in the header, the items, the phases and the payments', () => {
  assert.equal(problema({}), 'ok');
  assert.match(problema({ empresa: '3' }), /empresa/);
  assert.match(problema({ cliente: '' }), /cliente/);
  assert.match(problema({ cliente: '', tipo: 'C' }), /fornecedor/);
  assert.match(problema({ status: '77' }), /status/);
  assert.match(problema({ vendedor: '6' }), /Vendedor/);
  assert.match(problema({ centro: '1', subcentro: '183' }), /não é do centro/);
  assert.equal(problema({ centro: '4', subcentro: '183' }), 'ok');
  assert.match(problema({ data: '2026-02-31' }), /Data/);
  assert.match(problema({ frete: '12' }), /frete/i, 'numbers only: the screen converts the text');
  assert.match(problema({ desconto: 100 }), /desconto é maior/);
  assert.match(problema({ itens: [] }), /pelo menos um produto/);
  const item = (x) => problema({ itens: [{ produto: '10', quantidade: 2, valorUnitario: 5, ...x }] });
  assert.match(item({ quantidade: 0 }), /Item 1: informe a quantidade/);
  assert.match(item({ desconto: 10.01 }), /desconto maior/);
  assert.match(item({ item: 1 }), /não é deste pedido/);
  assert.match(item({ fases: [{ fase: '1', quantidade: 1.5 }, { fase: '8', quantidade: 1 }] }), /somam 2,5/);
  assert.match(item({ fases: [{ quantidade: 1 }] }), /escolha o pavimento/);
  assert.match(item({ fases: [{ fase: '99', quantidade: 1 }] }), /desconhecido/);
  assert.match(problema({ pagamentos: [{ forma: '6', valor: 1 }] }), /escolha a forma/);
  assert.match(problema({ pagamentos: [{ forma: '4', valor: 0 }] }), /informe o valor/);
  assert.match(problema({ pagamentos: [{ forma: '4', valor: 1, banco: '1' }] }), /banco/);
});

test('new pedido: continues the sequence, number equals code, totals, index, interaction; only adm2', async () => {
  const { e, s } = montar({ pedidos: { 882: doElevor() } });
  await recusa(s.gravar(undefined, novo()), /Autenticação/);
  await recusa(s.gravar('erp', novo()), /não autorizado/);
  await recusa(s.gravar('adm', novo({ cliente: '99' })), /pessoa 99/);
  await recusa(s.gravar('adm', novo({ itens: [{ produto: '77', quantidade: 1 }] })), /produto 77/);
  assert.deepEqual(await s.gravar('adm', novo({ desconto: 1, acrescimo: 2, frete: 3, observacoes: 'a\nb', itens: [{ produto: '10', quantidade: 3, valorUnitario: 10.555, desconto: 0.67, fases: [{ fase: '8', quantidade: 3 }] }] })), { codigo: '883' });
  const p = e.pedidos[883];
  assert.deepEqual([p.numero, p.situacao, p.itens[0].item, p.itens[0].valorTotal, p.valor, p.observacoes, p.tipoEntrega], ['883', 'normal', 1, 31, 35, 'a\nb', '0']);
  assert.deepEqual(p.itens[0].fases, [{ pavimento: '', fase: '8', subfase: '', quantidade: 3, entregue: 0 }]);
  assert.ok(!('vendedor' in p) && !('acrescimo' in p) && !('importadoEm' in p), 'empty fields stay out');
  assert.deepEqual(p.interacoes, [{ quando: `${HOJE}T10:20:30`, autor: 'adm', nomeAutor: 'Ana', status: '0', texto: 'Incluiu o Pedido' }]);
  assert.deepEqual([e.indice[0].codigo, e.indice[0].pendente, e.indice[0].produtos, e.indice[0].nomeCliente, e.contador], ['883', 3, ['10'], 'Cliente Sete', 884]);
  assert.deepEqual(await s.gravar('adm', novo()), { codigo: '884' });
});

test('change: keeps what the screen does not show, delivered and invoiced, and the totals the prices did not touch', async () => {
  const antes = doElevor({
    natureza: '999', itens: [linhaItem({ valorTotal: 20.01, entregue: 4, faturado: 4, precoTabela: 2, componentes: [{ produto: '11', quantidade: 1 }], fases: [{ pavimento: '', fase: '8', subfase: '', quantidade: 10, entregue: 4 }] }), linhaItem({ item: 3, produto: '11' })],
    pagamentos: [{ forma: '6', valor: 5, titulo: '70' }, { forma: '2', valor: 3, cheque: { numero: '12' } }],
  });
  const { e, s } = montar({ pedidos: { 882: antes } });
  const tela = (x) => novo({
    codigo: '882', natureza: '999', itens: [{ item: 1, produto: '10', quantidade: 10, valorUnitario: 2, fases: [{ fase: '8', quantidade: 10 }] }, { item: 3, produto: '11', quantidade: 5, valorUnitario: 2 }, { produto: '11', quantidade: 1, valorUnitario: 1 }],
    pagamentos: [{ linha: 0, forma: '6', valor: 5 }, { linha: 1, forma: '2', valor: 4 }], ...x,
  });
  await s.gravar('adm', tela());
  const p = e.pedidos[882];
  assert.deepEqual(p.itens.map((i) => [i.item, i.valorTotal, i.entregue]), [[1, 20.01, 4], [3, 10, 0], [4, 1, 0]]);
  assert.deepEqual([p.itens[0].precoTabela, p.itens[0].componentes.length, p.itens[0].fases[0].entregue, p.importadoEm, p.valor, p.status], [2, 1, 4, 'x', 31.01, '0']);
  assert.deepEqual([p.pagamentos[0].titulo, p.pagamentos[1].cheque, p.pagamentos[1].valor], ['70', { numero: '12' }, 4]);
  assert.deepEqual(e.historico[0].mudancas.itens, { antes: 2, depois: 3 });
  const itens = (i) => tela({ itens: [i, { item: 3, produto: '11', quantidade: 5, valorUnitario: 2 }] });
  await recusa(s.gravar('adm', itens({ item: 1, produto: '10', quantidade: 3, valorUnitario: 2 })), /abaixo do já entregue \(4\)/);
  await recusa(s.gravar('adm', itens({ item: 1, produto: '11', quantidade: 10, valorUnitario: 2 })), /produto de um item gravado não muda/);
  await recusa(s.gravar('adm', itens({ item: 1, produto: '10', quantidade: 10, valorUnitario: 2, fases: [] })), /fase com entrega/);
  await recusa(s.gravar('adm', tela({ itens: [{ item: 3, produto: '11', quantidade: 5, valorUnitario: 2 }] })), /já teve entrega/);
  await recusa(s.gravar('adm', tela({ pagamentos: [] })), /ligada a um título/);
  await recusa(s.gravar('adm', tela({ tipo: 'C' })), /tipo/);
  await recusa(s.gravar('adm', tela({ codigo: '900' })), /Não existe o pedido 900/);
});

test('an item invoiced above the pedido (it happens in Elevor) can still be changed, only not reduced', () => {
  const antes = doElevor({ itens: [linhaItem({ faturado: 12 })] });
  const com = (quantidade) => problema({ codigo: '882', itens: [{ item: 1, produto: '10', quantidade, valorUnitario: 2 }] }, antes);
  assert.deepEqual([com(10), com(11)], ['ok', 'ok']);
  assert.match(com(9), /abaixo do já faturado \(12\)/);
});

test('an item with an OP or in a load does not leave the pedido', async () => {
  const dois = { 882: doElevor({ itens: [linhaItem({ fases: [{ pavimento: '', fase: '8', subfase: '', quantidade: 10, entregue: 0 }] }), linhaItem({ item: 2, produto: '11' })] }) };
  const semDois = novo({ codigo: '882', itens: [{ item: 1, produto: '10', quantidade: 10, valorUnitario: 2, fases: [{ fase: '8', quantidade: 10 }] }] });
  const op = (situacao) => ({ codigo: '1113', situacao, estoqueAtualizado: false, pedidos: [{ pedido: '882', item: 2 }] });
  await recusa(montar({ pedidos: dois, ops: [op('normal')] }).s.gravar('adm', semDois), /tem a OP 1113/);
  await recusa(montar({ pedidos: dois, cargas: [{ codigo: '50', itens: [{ pedido: '882', item: 2 }] }] }).s.gravar('adm', semDois), /expedição 50/);
  const livre = montar({ pedidos: dois, ops: [op('cancelada')] });
  await livre.s.gravar('adm', semDois);
  assert.equal(livre.e.pedidos[882].itens.length, 1);
  const semFase = novo({ codigo: '882', itens: [{ item: 1, produto: '10', quantidade: 10, valorUnitario: 2 }, { item: 2, produto: '11', quantidade: 10, valorUnitario: 2 }] });
  await recusa(montar({ pedidos: dois, cargas: [{ codigo: '51', itens: [{ pedido: '882', item: 1, fase: '8' }] }] }).s.gravar('adm', semFase), /fase não pode sair/);
});

test('status, cancel, reactivate and delete', async () => {
  const op = { codigo: '1113', situacao: 'normal', estoqueAtualizado: false, pedidos: [{ pedido: '882', item: 1 }] };
  const { e, s } = montar({ pedidos: { 882: doElevor() } });
  await recusa(s.mudarStatus('adm', { codigo: '882', status: '0' }), /já está em 02-Aberto/);
  await recusa(s.mudarStatus('adm', { codigo: '882', status: '99' }), /desconhecido/);
  await s.mudarStatus('adm', { codigo: '882', status: '9', texto: 'voltou a orçar' });
  assert.deepEqual([e.pedidos[882].status, e.indice[0].status, e.pedidos[882].interacoes.at(-1).texto, e.indice[0].nomeCliente], ['9', '9', 'voltou a orçar', 'Cliente Sete']);
  await recusa(s.mudarStatus('adm', { codigo: '882', status: '2' }), /não se passa/);
  await s.mudarStatus('adm', { codigo: '882', status: '0' });
  await recusa(s.mudarSituacao('adm', { codigo: '882' }), /motivo/);
  await recusa(montar({ pedidos: { 882: doElevor() }, ops: [op] }).s.mudarSituacao('adm', { codigo: '882', motivo: 'x' }), /OP em aberto \(1113\)/);
  await recusa(montar({ pedidos: { 882: doElevor() }, cargas: [{ codigo: '50', status: 'aberta' }] }).s.mudarSituacao('adm', { codigo: '882', motivo: 'x' }), /expedição 50/);
  await recusa(montar({ pedidos: { 882: doElevor({ itens: [linhaItem({ entregue: 1 })] }) } }).s.mudarSituacao('adm', { codigo: '882', motivo: 'x' }), /entrega ou nota/);
  await s.mudarSituacao('adm', { codigo: '882', motivo: 'desistiu' });
  assert.deepEqual([e.pedidos[882].situacao, e.pedidos[882].motivoCancelamento, e.indice[0].situacao], ['cancelado', 'desistiu', 'cancelado']);
  await recusa(s.gravar('adm', novo({ codigo: '882' })), /reative/);
  await recusa(s.mudarStatus('adm', { codigo: '882', status: '2' }), /reative/);
  await s.mudarSituacao('adm', { codigo: '882', reativar: true });
  assert.ok(e.pedidos[882].situacao === 'normal' && !('motivoCancelamento' in e.pedidos[882]));
  await recusa(s.excluir('adm', { codigo: '882' }), /veio do Elevor/);
  const { codigo } = await s.gravar('adm', novo());
  await recusa(montar({ pedidos: { 883: { ...e.pedidos[codigo] } }, notas: ['883'] }).s.excluir('adm', { codigo: '883' }), /OP, expedição ou nota/);
  await s.excluir('adm', { codigo });
  assert.ok(!e.pedidos[codigo] && !e.indice.some((i) => i.codigo === codigo));
});

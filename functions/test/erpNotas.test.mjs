import assert from 'node:assert/strict';
import test from 'node:test';
import { chaveValida, createErpNotasService, custoDaEntrada, fatorDoFornecedor } from '../lib/erpNotas.js';

// Notas do ERP: a natureza decide o estoque, o custo e os títulos; a nota mexe no pedido e na carga; cancelar desfaz tudo.
const HOJE = '2026-12-23';
const chaveDe = (sem) => { let s = 0; for (let k = 42, p = 2; k >= 0; k--, p = p === 9 ? 2 : p + 1) s += Number(sem[k]) * p; const r = s % 11; return sem + (r < 2 ? 0 : 11 - r); };
const chave = (cnpj, numero, modelo = '55') => chaveDe(`432612${cnpj}${modelo}001${String(numero).padStart(9, '0')}112345678`);
const CNPJ = '11222333000181';
const FORNECEDOR = '99888777000166';
const mapa = (l) => new Map(l.map((x) => [x.codigo, x]));
const CAT = {
  empresas: mapa([{ codigo: '1', cnpj: CNPJ }, { codigo: '3', cnpj: '44555666000199' }]),
  naturezas: mapa([
    { codigo: '2', tipo: 'E', estoqueProprio: '+', atualizaCusto: '1', tipoDocumentoPagar: '20', planoContas: '116', pagaAPrazo: '1', pagaBoleto: '1' },
    { codigo: '4', tipo: 'E', estoqueProprio: '+' }, { codigo: '41', tipo: 'E', tipoDocumentoPagar: '20', planoContas: '116' },
    { codigo: '11', tipo: 'E', serie: 'GER', estoqueProprio: '+', atualizaCusto: '1', tipoDocumentoPagar: '20', planoContas: '116' },
    { codigo: '12', tipo: 'S', serie: 'GER', estoqueProprio: '-', estoqueRetirado: '+' }, { codigo: '14', tipo: 'E', serie: 'GER', estoqueProprio: '+', estoqueRetirado: '-' },
    { codigo: '16', tipo: 'E', serie: 'GER', atualizaCusto: '1', tipoDocumentoPagar: '20', planoContas: '116', naturezaTransferencia: '17', empresaTransferencia: '1' },
    { codigo: '17', tipo: 'S', serie: 'GER', estoqueProprio: '+', atualizaCusto: '1', tipoDocumentoReceber: '22' }, { codigo: '19', tipo: 'S', estoqueProprio: '-', remessaEntregaFutura: '1' },
    { codigo: '39', tipo: 'S', serie: 'GER', estoqueProprio: '-', naturezaTransferencia: '14' },
    { codigo: '22', tipo: 'S', serie: 'GER', estoqueProprio: '-', planoContas: '172' }, { codigo: '25', tipo: 'S', serie: 'GER', estoqueProprio: '-', tipoDocumentoReceber: '22', planoContas: '293' },
    { codigo: '23', tipo: 'S', estoqueProprio: '-', tipoDocumentoReceber: '22', planoContas: '269' }, { codigo: '99', tipo: 'S', inativo: '1' },
  ]),
  vendedores: new Set(['8']), planos: mapa([{ codigo: '116', analitica: '1' }, { codigo: '172', analitica: '1' }, { codigo: '269', analitica: '1' }, { codigo: '293', analitica: '1' }, { codigo: '100', analitica: '' }]),
  centros: mapa([{ codigo: '5', descricao: 'FÁBRICA', subcentros: '111,112' }, { codigo: '6', descricao: 'OBRAS', subcentros: '' }]), contas: new Set(['13']), situacoes: new Set(['1']),
};
const linhaEstoque = (x) => ({ empresa: '1', tipo: '1', cliente: '', saldo: 10, custo: 4, custoMedio: 4, minimo: 0, maximo: 0, ultimaEntrada: '', ultimaSaida: '', ultimaCompra: '', ...x });
const itemPedido = (x) => ({ item: 1, produto: '100', quantidade: 8, valorUnitario: 5, valorTotal: 40, entregue: 0, faturado: 0, ...x });
const pedido = (codigo, x) => ({ codigo, numero: codigo, tipo: 'V', status: '0', situacao: 'normal', data: '2026-12-01', valor: 40, empresa: '1', cliente: '7', itens: [itemPedido()], pagamentos: [], ...x });
const item = (x) => ({ produto: '100', quantidade: 2, valorUnitario: 5, ...x });
/** Uma nota gerencial de 10,00 com o centro 5; cada teste troca o que precisa. */
const nota = (x) => ({ emissaoPropria: true, empresa: '1', pessoa: '7', natureza: '22', emissao: HOJE, itens: [item()], rateio: [{ centro: '5', valor: 10 }], ...x });
const compra = (x) => nota({ emissaoPropria: false, natureza: '2', modelo: '55', numero: '813408', serie: '5', chave: chave(FORNECEDOR, 813408), emissao: '2026-12-20', movimento: '2026-12-22', formasPagamento: [{ forma: '5', vencimento: '2027-01-20', valor: 10 }], ...x });

function montar({ notas = [], pedidos = [], cargas = [], titulos = [], bloqueia = [] } = {}) {
  const por = (l) => Object.fromEntries(structuredClone(l).map((x) => [x.codigo, x]));
  const produto = (codigo) => ({ codigo, descricao: `P${codigo}`, estoques: [linhaEstoque()], codigosFornecedor: [] });
  const e = {
    notas: por(notas), pedidos: por(pedidos), cargas: por(cargas), titulos: por(titulos), kardex: [], produtos: por([produto('100'), produto('101')]), pessoas: { 7: { nome: 'Cliente Sete' }, 90: { nome: 'Transporte' } },
    contadores: {}, series: {}, indices: { 'produtos-0': [{ codigo: '100' }, { codigo: '101' }] }, abertos: { P: [], R: [] }, historico: [],
  };
  const transacao = async (fn) => {
    const pend = []; let gravou = false;
    const ler = async (v) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(v ?? null); };
    const grava = (f) => { gravou = true; pend.push(f); };
    const r = await fn({
      lerProduto: (c) => ler(e.produtos[c]), lerContadorKardex: () => ler(e.contadores.kardex), lerPosteriores: (k, d) => ler(e.kardex.filter((m) => m.chave === k && m.data > d)), lerIndice: (n) => ler(e.indices[n] ?? []),
      gravarMovimento: (m) => grava(() => e.kardex.push(m)), corrigirSaldo: (c, s) => grava(() => { e.kardex.find((m) => m.codigo === c).saldoApos = s; }),
      gravarEstoques: (p, l) => grava(() => { e.produtos[p].estoques = structuredClone(l); }), gravarIndice: (n, i) => grava(() => { e.indices[n] = i; }), gravarContadorKardex: (n) => grava(() => { e.contadores.kardex = n; }),
      lerNota: (c) => ler(e.notas[c]), notasIguais: (k, v) => ler(Object.values(e.notas).filter((n) => n[k] === v)), lerPessoa: (c) => ler(e.pessoas[c]), lerPedido: (c) => ler(e.pedidos[c]), lerExpedicao: (c) => ler(e.cargas[c]),
      lerCargasDosPedidos: (l) => ler(Object.values(e.cargas).filter((x) => x.pedidos.some((p) => l.includes(p)))), lerContador: (n) => ler(e.contadores[n]), lerNumeracao: (k) => ler(e.series[k]),
      maiorNumero: (emp, s) => ler(Math.max(0, ...Object.values(e.notas).filter((n) => n.empresa === emp && n.serie === s).map((n) => Number(n.numero)))), lerAbertos: (t) => ler(e.abertos[t]),
      titulosDaNota: (c) => ler(Object.values(e.titulos).filter((t) => t.nota === c)), movimentosDaNota: (c) => ler(e.kardex.filter((m) => m.origem.tipo === 'nota' && m.origem.codigo === c)),
      gravarNota: (n) => grava(() => { e.notas[n.codigo] = structuredClone(n); }), gravarTitulo: (t) => grava(() => { e.titulos[t.codigo] = structuredClone(t); }), gravarItensDoPedido: (c, i) => grava(() => { e.pedidos[c].itens = i; }),
      gravarItensDaCarga: (c, i) => grava(() => { e.cargas[c].itens = i; }), gravarCodigosFornecedor: (p, l, f) => grava(() => { Object.assign(e.produtos[p], { codigosFornecedor: l, fornecedores: [f] }); }), gravarContador: (n, v) => grava(() => { e.contadores[n] = v; }),
      gravarNumeracao: (k, v) => grava(() => { e.series[k] = v; }), gravarAbertos: (t, i) => grava(() => { e.abertos[t] = i; }), gravarHistorico: (x) => grava(() => e.historico.push(x)),
    });
    for (const f of pend) f();
    return r;
  };
  const getEmployee = async (uid) => ({ adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } })[uid];
  const regras = async () => ({ fechadoAte: '2026-03-18', bloqueiaNegativo: new Set(bloqueia) });
  return { e, s: createErpNotasService({ getEmployee, catalogos: async () => CAT, regras, transacao }, () => HOJE, () => `${HOJE}T15:00:00`) };
}
const recusa = (p, re) => assert.rejects(p, (x) => { assert.match(x.message, re); return true; });
const estoque = (e, p = '100') => e.produtos[p].estoques.map((l) => [l.empresa, l.tipo, l.cliente, l.saldo, l.custoMedio]);

test('the note is checked: access, nature, dates, key, items, payments and cost centres', async () => {
  const { e, s } = montar();
  await recusa(s.gravar(undefined, nota()), /Autenticação/);
  await recusa(s.gravar('erp', nota()), /não autorizado/);
  for (const [x, re] of [
    [{ empresa: '9' }, /empresa/], [{ pessoa: '' }, /cliente/], [{ pessoa: '8' }, /Não existe a pessoa 8/], [{ natureza: '99' }, /inativa/], [{ natureza: '39' }, /transfere o estoque/], [{ emissao: '2026-12-24' }, /depois de hoje/],
    [{ movimento: '2026-12-22' }, /antes da emissão/], [{ emissao: '2026-03-10' }, /fechado até 18\/03\/2026/], [{ itens: [] }, /pelo menos um item/], [{ itens: [item({ produto: '500' })] }, /Não existe o produto 500/],
    [{ itens: [item({ quantidade: 0 })] }, /Item 1: informe a quantidade/], [{ itens: [item({ valorTotal: 12 })] }, /não é a quantidade vezes o unitário/], [{ itens: [item({ valorDesconto: 11 })] }, /desconto passa/], [{ itens: [item({ cfop: '5102' })] }, /CFOP/],
    [{ valorTotal: 11 }, /não é a soma dos itens \(10,00\)/], [{ rateio: [] }, /centro de custo/], [{ rateio: [{ centro: '5', valor: 9 }] }, /não somam o total/], [{ rateio: [{ centro: '6', subcentro: '111', valor: 10 }] }, /subcentro não é do centro OBRAS/],
    [{ plano: '100' }, /analítica/], [{ vendedor: '9' }, /Vendedor/], [{ natureza: '25', formasPagamento: [{ forma: '6', valor: 10 }] }, /escolha Dinheiro/], [{ natureza: '25', formasPagamento: [{ forma: '5', valor: 9 }] }, /somam 9,00, e a nota é de 10,00/],
    [{ natureza: '25', formasPagamento: [{ forma: '5', valor: 10, vencimento: '2026-12-01' }] }, /vencimento inválido/], [{ natureza: '23' }, /modelo/], [{ natureza: '23', modelo: '55', numero: '5' }, /Informe a chave/],
    [{ natureza: '23', modelo: '55', numero: '5', chave: chave(FORNECEDOR, 5) }, /não é desta empresa/], [{ natureza: '23', modelo: '55', numero: '6', chave: chave(CNPJ, 5) }, /de outra nota/], [{ transporte: { transportador: '91' } }, /transportador 91/],
  ]) await recusa(s.gravar('adm', nota(x)), re);
  await recusa(s.gravar('adm', compra({ natureza: '22' })), /natureza de entrada/);
  await recusa(s.gravar('adm', compra({ natureza: '2', formasPagamento: [{ forma: '1', valor: 10 }] })), /não permite esta forma/);
  await recusa(s.gravar('adm', compra({ chave: `${chave(FORNECEDOR, 813408).slice(0, 43)}x` })), /não confere/);
  assert.deepEqual([Object.keys(e.notas).length, e.kardex.length], [0, 0]);
  assert.ok(chaveValida(chave(CNPJ, 5)) && !chaveValida('1'.repeat(44)));
});

test('consumption: leaves the stock at the average cost, continues the series of Elevor and has no receivable', async () => {
  const { e, s } = montar({ notas: [{ codigo: '900', numero: '10528', serie: 'GER', empresa: '1', emissaoPropria: true, situacao: 'normal' }] });
  assert.deepEqual(await s.gravar('adm', nota()), { codigo: '1000000', numero: '10529', titulos: 0, movimentos: 1 });
  assert.equal((await s.gravar('adm', nota())).numero, '10530');
  assert.deepEqual(estoque(e), [['1', '1', '', 6, 4]]);
  const { entrega, itens, plano, saida, modelo } = e.notas[1000000];
  assert.deepEqual({ entrega, itens, plano, saida, modelo }, { entrega: { entregue: false }, itens: [{ item: 1, produto: '100', quantidade: 2, valorUnitario: 5, valorTotal: 10, tipoEstoque: '1' }], plano: '172', saida: HOJE, modelo: 'GER' });
  assert.deepEqual(e.kardex[0].origem, { tipo: 'nota', codigo: '1000000', numero: '10529' });
  await recusa(montar({ bloqueia: ['1'] }).s.gravar('adm', nota({ itens: [item({ quantidade: 11 })], rateio: [{ centro: '5', valor: 55 }] })), /bloqueia estoque negativo/);
});

test('tools: go from own stock to the one held by the employee and come back, at the same cost', async () => {
  const { e, s } = montar();
  await s.gravar('adm', nota({ natureza: '12' }));
  assert.deepEqual(estoque(e), [['1', '1', '', 8, 4], ['1', '3', '7', 2, 4]]);
  assert.deepEqual(e.notas[1000000].itens[0].estoques, [{ tipoEstoque: '1' }, { tipoEstoque: '3', terceiro: '7' }]);
  const { codigo } = await s.gravar('adm', nota({ natureza: '14', itens: [item({ quantidade: 1, valorUnitario: 10 })] }));
  assert.deepEqual([e.notas[codigo].tipo, ...estoque(e)], ['E', ['1', '1', '', 9, 4], ['1', '3', '7', 1, 4]]);
  await s.cancelar('adm', { codigo, motivo: 'erro' });
  assert.deepEqual(estoque(e), [['1', '1', '', 8, 4], ['1', '3', '7', 2, 4]]);
});

test('purchase: composed cost changes the average, one payable per instalment, the supplier code is learnt, never twice', async () => {
  const { e, s } = montar();
  const itens = [item({ quantidade: 10, valorUnitario: 6, valorFrete: 5, valorIpi: 6, valorDesconto: 1, xml: { codigo: 'ABC', quantidade: 2, unidade: 'CX' } })];
  const c = compra({ itens, formasPagamento: [{ forma: '5', vencimento: '2027-01-20', valor: 35 }, { forma: '4', vencimento: '2027-02-20', valor: 35 }], rateio: [{ centro: '5', subcentro: '111', valor: 50 }, { centro: '6', valor: 20 }] });
  assert.deepEqual(await s.gravar('adm', c), { codigo: '1000000', numero: '813408', titulos: 2, movimentos: 1 });
  assert.deepEqual(estoque(e), [['1', '1', '', 20, 5.5]], '(10 x 4 + 10 x 7) / 20');
  assert.equal(e.kardex[0].data, '2026-12-22', 'the day it came in');
  const t = e.titulos[1000001];
  assert.deepEqual([t.tipo, t.numero, t.sequencia, t.parcelas, t.grupo, t.tipoDocumento, t.emissao, t.vencimento, t.valor, t.saldo, t.nota, t.nomePessoa], ['P', '813408', 2, 2, '1000000', '20', '2026-12-22', '2027-02-20', 35, 35, '1000000', 'Cliente Sete']);
  assert.deepEqual(t.rateio, [{ plano: '116', centro: '5', subcentro: '111', valor: 25 }, { plano: '116', centro: '6', subcentro: '', valor: 10 }]);
  assert.deepEqual([e.notas[1000000].formasPagamento.map((f) => f.titulo), e.abertos.P.map((x) => x.codigo), e.contadores], [['1000000', '1000001'], ['1000000', '1000001'], { kardex: 1000001, notas: 1000001, titulos: 1000002 }]);
  assert.deepEqual(e.produtos[100].codigosFornecedor, [{ fornecedor: '7', codigo: 'ABC', multiplicador: 5, divisor: 0, codigoBarras: '' }]);
  assert.deepEqual(e.produtos[100].fornecedores, ['7'], 'the screen finds the products of a supplier by this list');
  await recusa(s.gravar('adm', c), /já foi lançada \(código 1000000\)/);
  await recusa(s.gravar('adm', { ...c, chave: '' }), /já foi lançada/);
  e.titulos[1000000].baixas = [{ recibo: '1' }];
  await recusa(s.cancelar('adm', { codigo: '1000000', motivo: 'errada' }), /exclua a baixa/);
  e.titulos[1000000].baixas = [];
  await recusa(s.cancelar('adm', { codigo: '1000000' }), /motivo/);
  assert.deepEqual(await s.cancelar('adm', { codigo: '1000000', motivo: 'errada' }), { codigo: '1000000', movimentos: 1, titulos: 2 });
  assert.deepEqual([estoque(e), e.abertos.P, e.titulos[1000001].situacaoFinanceira, e.notas[1000000].situacao], [[['1', '1', '', 10, 4]], [], 'cancelado', 'cancelada']);
  await recusa(s.cancelar('adm', { codigo: '1000000', motivo: 'de novo' }), /já está cancelada/);
  assert.equal((await s.gravar('adm', c)).codigo, '1000001', 'after the cancel the same note may come in again');
  assert.equal(custoDaEntrada(item({ quantidade: 4, valorTotal: 20, valorIcmsSt: 2 })), 5.5);
  assert.deepEqual([fatorDoFornecedor({ multiplicador: 0, divisor: 4 }), fatorDoFornecedor({ multiplicador: 100, divisor: 0 })], [0.25, 100]);
});

test('withholdings leave the instalments; a nature with no document type has no title; a service moves no stock', async () => {
  const { e, s } = montar();
  const servico = compra({ natureza: '41', modelo: '03', chave: '', itens: [item({ servico: true })], retencoes: { inss: 1 }, formasPagamento: [{ forma: '5', vencimento: '2027-01-20', valor: 9 }] });
  assert.deepEqual(await s.gravar('adm', servico), { codigo: '1000000', numero: '813408', titulos: 1, movimentos: 0 });
  assert.deepEqual([e.notas[1000000].valorServicos, e.notas[1000000].valorProdutos, e.titulos[1000000].valor], [10, undefined, 9]);
  assert.equal((await s.gravar('adm', nota({ formasPagamento: [{ forma: '1', valor: 10 }] }))).titulos, 0);
  // A NFS-e própria: o total já é sem as retenções.
  const nfs = (x) => nota({ natureza: '23', modelo: 'NFS', numero: '12', serie: 'SE', itens: [item({ servico: true })], retencoes: { inss: 1 }, rateio: [{ centro: '5', valor: 9 }], formasPagamento: [{ forma: '5', valor: 9 }], ...x });
  await recusa(s.gravar('adm', nfs({ rateio: [{ centro: '5', valor: 10 }] })), /não somam o total da nota \(9,00\)/);
  const { codigo } = await s.gravar('adm', nfs());
  assert.deepEqual([e.notas[codigo].valorTotal, e.notas[codigo].valorServicos], [9, 10]);
});

test('automatic transfer: the bill stays with the buyer and the stock enters the other company; they are cancelled together', async () => {
  const { e, s } = montar();
  const c = compra({ empresa: '3', natureza: '16' });
  assert.deepEqual(await s.gravar('adm', c), { codigo: '1000000', numero: '813408', titulos: 1, movimentos: 1, transferencia: '1000001' });
  const [a, b] = [e.notas[1000000], e.notas[1000001]];
  assert.deepEqual([a.empresa, a.transferencia, a.itens[0].tipoEstoque, b.empresa, b.natureza, b.tipo, b.transferencia, b.itens[0].tipoEstoque, b.formasPagamento, e.titulos[1000000].empresa],
    ['3', { destino: '1000001' }, undefined, '1', '17', 'E', { origem: '1000000' }, '1', [], '3']);
  assert.deepEqual(estoque(e), [['1', '1', '', 12, 4.166667]]);
  await recusa(s.cancelar('adm', { codigo: '1000001', motivo: 'x' }), /transferência da nota 1000000/);
  await s.cancelar('adm', { codigo: '1000000', motivo: 'x' });
  assert.deepEqual([e.notas[1000001].situacao, estoque(e)], ['cancelada', [['1', '1', '', 10, 4]]]);
  // As do Elevor não se apontam.
  const velhas = ['3', '1'].map((empresa, k) => ({ codigo: `${50 + k}`, numero: '77', serie: '1', pessoa: '7', tipo: 'E', situacao: 'normal', empresa, natureza: k ? '17' : '16', itens: [], formasPagamento: [], importadoEm: 'x' }));
  const elevor = montar({ notas: velhas });
  await recusa(elevor.s.cancelar('adm', { codigo: '51', motivo: 'x' }), /transferência da nota 50/);
  await elevor.s.cancelar('adm', { codigo: '50', motivo: 'x' });
  assert.equal(elevor.e.notas[51].situacao, 'cancelada');
  await s.gravar('adm', compra({ natureza: '16' }));
  assert.ok(!e.notas[1000003], 'the company of the stock buys for itself: no second note');
  const gerencial = await s.gravar('adm', nota({ empresa: '3', natureza: '16' }));
  assert.deepEqual([gerencial.numero, e.notas[gerencial.transferencia].emissaoPropria, e.notas[gerencial.transferencia].entrada, e.notas[gerencial.transferencia].saida], ['1', false, HOJE, undefined]);
});

test('sale of a pedido in a load: invoiced, linked to the load, and free again after the cancel', async () => {
  const carga = { codigo: '50', empresa: '1', status: 'finalizada', pedidos: ['882'], itens: [{ pedido: '882', item: 1, produto: '100', quantidade: 6 }, { pedido: '882', item: 2, produto: '101', quantidade: 1 }] };
  const { e, s } = montar({ pedidos: [pedido('882', { itens: [itemPedido({ faturado: 2 }), itemPedido({ item: 2, produto: '101' })] }), pedido('883', { tipo: 'C' }), pedido('884', { situacao: 'cancelado' })], cargas: [carga] });
  const venda = (x, y) => nota({ natureza: '23', modelo: '55', numero: '5384', serie: '00', chave: chave(CNPJ, 5384), itens: [item({ quantidade: 6, pedido: { codigo: '882', item: 1 }, ...x })], rateio: [{ centro: '5', valor: 30 }], formasPagamento: [{ forma: '4', valor: 30, vencimento: HOJE }], expedicao: '50', ...y });
  await recusa(s.gravar('adm', venda({ quantidade: 7, valorUnitario: 30 / 7 })), /passa do que falta faturar \(6\)/);
  await recusa(s.gravar('adm', venda({ produto: '101' })), /não é o do pedido/);
  await recusa(s.gravar('adm', venda({ pedido: { codigo: '883', item: 1 } })), /é de compra/);
  await recusa(s.gravar('adm', venda({ pedido: { codigo: '884', item: 1 } })), /cancelado/);
  await recusa(s.gravar('adm', venda({}, { expedicao: '51' })), /expedição 51/);
  const { codigo } = await s.gravar('adm', venda());
  assert.deepEqual([e.pedidos[882].itens.map((i) => i.faturado), e.cargas[50].itens.map((l) => l.nota), e.notas[codigo].pedidos, e.titulos[1000000].tipo, estoque(e)[0][3]], [[8, 0], [codigo, undefined], ['882'], 'R', 4]);
  // A remessa da entrega futura vem depois da venda, que já faturou tudo.
  await s.gravar('adm', venda({}, { natureza: '19', numero: '5385', chave: chave(CNPJ, 5385), expedicao: '', formasPagamento: [] }));
  assert.equal(e.pedidos[882].itens[0].faturado, 14);
  await recusa(s.gravar('adm', venda({}, { natureza: '19', numero: '5386', chave: chave(CNPJ, 5386), formasPagamento: [] })), /já tem a nota 1000000/);
  await s.cancelar('adm', { codigo, motivo: 'troca' });
  assert.deepEqual([e.pedidos[882].itens[0].faturado, 'nota' in e.cargas[50].itens[0]], [8, false]);
});

test('delivery: confirm with who received, undo; only an active outgoing note', async () => {
  const base = { tipo: 'S', situacao: 'normal', emissao: '2026-12-20', numero: '1', itens: [], formasPagamento: [] };
  const { e, s } = montar({ notas: [{ ...base, codigo: '10' }, { ...base, codigo: '11', tipo: 'E' }, { ...base, codigo: '12', situacao: 'cancelada' }] });
  await recusa(s.entrega('adm', { codigo: '11' }), /saída/);
  await recusa(s.entrega('adm', { codigo: '12' }), /cancelada/);
  await recusa(s.entrega('adm', { codigo: '10', desfazer: true }), /não está como entregue/);
  await recusa(s.entrega('adm', { codigo: '10', em: '2026-12-23T16:00' }), /depois de agora/);
  await recusa(s.entrega('adm', { codigo: '10', em: '2026-12-19T16:00' }), /antes da emissão/);
  await s.entrega('adm', { codigo: '10', em: '2026-12-22T10:30', recebedor: ' Fulano  de Tal ' });
  assert.deepEqual(e.notas[10].entrega, { entregue: true, em: '2026-12-22T10:30', recebedor: 'Fulano de Tal', por: 'adm' });
  await recusa(s.entrega('adm', { codigo: '10' }), /já foi confirmada/);
  await s.entrega('adm', { codigo: '10', desfazer: true });
  assert.deepEqual(e.notas[10].entrega, { entregue: false });
});

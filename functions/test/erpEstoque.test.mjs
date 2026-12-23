import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferirAcerto, conferirContagem, createErpEstoqueService } from '../lib/erpEstoque.js';
import { mediaDaEntrada, mediaDoEstorno, semEstorno } from '../lib/erpEstoqueMotor.js';
import { conferirProducao, createErpProducaoService } from '../lib/erpProducao.js';

const HOJE = '2026-12-23';
const funcionarios = { adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } };
const linha = (saldo, custoMedio, x = {}) => ({ empresa: '1', tipo: '1', cliente: '', saldo, custo: custoMedio, custoMedio, minimo: 0, maximo: 0, ultimaEntrada: '2026-03-01', ultimaSaida: '', ultimaCompra: '', ...x });
const EMPRESAS = new Set(['1', '2']);
const STATUS = [
  { codigo: '1', descricao: 'Finalizado', sequencia: 12, atualizaEstoque: true, finalizado: true }, { codigo: '0', descricao: 'Aberto', sequencia: 1, atualizaEstoque: false, finalizado: false },
  { codigo: '2', descricao: '101 - ESTRIBO', sequencia: 3, atualizaEstoque: false, finalizado: false },
];

/** Um banco em memória que recusa ler depois de gravar, como a transação do Firestore, e só aplica as gravações no fim. */
function montar({ produtos = {}, kardex = {}, contagens = {}, ops = {}, pedidos = {}, bloqueia = [], hoje = HOJE } = {}) {
  const e = {
    produtos: structuredClone(produtos), kardex: structuredClone(kardex), contagens: structuredClone(contagens), ops: structuredClone(ops), contadores: {}, historico: [],
    indices: { producoes: Object.values(ops).map((o) => ({ codigo: o.codigo, nomeCliente: 'Obra' })) },
  };
  for (const n of [0, 1, 2, 3]) {
    e.indices[`produtos-${n}`] = Object.values(produtos).filter((p) => Number(p.codigo) % 4 === n).map((p) => ({ codigo: p.codigo, estoque: 0 }));
    e.indices[`estoque-${n}`] = Object.values(produtos).filter((p) => Number(p.codigo) % 4 === n).flatMap((p) => (p.estoques ?? []).map((l) => ({ produto: p.codigo, ...l })));
  }
  const transacao = async (fn) => {
    const pend = []; let gravou = false;
    const ler = async (f) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(f() ?? null); };
    const grava = (f) => { gravou = true; pend.push(f); };
    const doTipo = (tipo) => (c) => ler(() => Object.values(e.kardex).filter((m) => m.origem.tipo === tipo && m.origem.codigo === c));
    const r = await fn({
      lerProduto: (c) => ler(() => e.produtos[c]), lerContadorKardex: () => ler(() => e.contadores.kardex),
      lerPosteriores: (chave, data) => ler(() => Object.values(e.kardex).filter((m) => m.chave === chave && m.data > data).sort((a, b) => a.data.localeCompare(b.data) || a.seq - b.seq)),
      lerIndice: async (n) => (await ler(() => e.indices[n])) ?? [],
      gravarMovimento: (m) => grava(() => { assert.ok(!e.kardex[m.codigo], 'movement code reused'); e.kardex[m.codigo] = structuredClone(m); }),
      corrigirSaldo: (c, s) => grava(() => { e.kardex[c].saldoApos = s; }), gravarEstoques: (p, l) => grava(() => { e.produtos[p].estoques = structuredClone(l); }),
      gravarIndice: (n, i) => grava(() => { e.indices[n] = structuredClone(i); }), gravarContadorKardex: (n) => grava(() => { e.contadores.kardex = n; }),
      lerMovimento: (c) => ler(() => e.kardex[c] && { ...e.kardex[c], estornadoPor: Object.values(e.kardex).find((m) => m.estornoDe === c)?.codigo }),
      movimentosDaContagem: doTipo('contagem'), movimentosDaOp: doTipo('producao'), lerContagem: (c) => ler(() => e.contagens[c]), lerContadorContagem: () => ler(() => e.contadores.contagens),
      gravarContagem: (c) => grava(() => { e.contagens[c.codigo] = structuredClone(c); }), apagarContagem: (c) => grava(() => { delete e.contagens[c]; }),
      gravarContadorContagem: (n) => grava(() => { e.contadores.contagens = n; }), existePessoa: (c) => ler(() => c === '7'), existeProduto: (c) => ler(() => Boolean(e.produtos[c])),
      lerOp: (c) => ler(() => e.ops[c]), lerIndiceOps: () => ler(() => e.indices.producoes), lerContadorOp: () => ler(() => e.contadores.ops),
      lerPessoa: (c) => ler(() => (c === '7' ? { nome: 'Obra Exemplo' } : null)), lerPedido: (c) => ler(() => pedidos[c]),
      gravarOp: (o) => grava(() => { e.ops[o.codigo] = structuredClone(o); }), apagarOp: (c) => grava(() => { delete e.ops[c]; }),
      gravarIndiceOps: (i) => grava(() => { e.indices.producoes = structuredClone(i); }), gravarContadorOp: (n) => grava(() => { e.contadores.ops = n; }),
      gravarHistorico: (x) => grava(() => e.historico.push(x)),
    });
    for (const f of pend) f();
    return r;
  };
  const store = {
    getEmployee: async (uid) => funcionarios[uid], transacao, status: async () => STATUS,
    regras: async () => ({ regras: { fechadoAte: '2026-03-18', bloqueiaNegativo: new Set(bloqueia) }, empresas: EMPRESAS }),
  };
  return { e, estoque: createErpEstoqueService(store, () => hoje), producao: createErpProducaoService(store, () => hoje) };
}
const recusa = (p, re) => assert.rejects(p, (x) => { assert.match(x.message, re); return true; });
const acerto = (x) => ({ empresa: '1', produto: '10', tipoEstoque: '1', terceiro: '', data: HOJE, modo: 'saldo', quantidade: 12, motivo: 'Inventário', observacao: '', ...x });
const cimento = { codigo: '10', descricao: 'CIMENTO', unidadeVenda: 'KG', estoques: [linha(10, 2)] };

test('average cost: weighted entry, negative balance out of the average, and the undo of an entry', () => {
  assert.equal(mediaDaEntrada(10, 2, 10, 4), 3);
  assert.equal(mediaDaEntrada(-5, 2, 10, 4), 4, 'a negative balance does not weigh');
  assert.equal(mediaDoEstorno(20, 3, 10, 4), 2, 'undoing the entry gives the average before it');
  assert.equal(mediaDoEstorno(10, 3, 10, 4), 3, 'without balance left, the average stays');
  assert.equal(mediaDoEstorno(-90, 4, 10, 4, { antes: 0.85, depois: 4 }), 0.85, 'with a negative balance, back to the average before');
  assert.equal(mediaDoEstorno(15, 3, 10, 4, { antes: 2, depois: 3 }), 2, 'an exit in between does not change the average');
  assert.equal(mediaDoEstorno(30, 5, 10, 4, { antes: 2, depois: 3 }), 5.5, 'another entry in between: take its value out');
});

test('acerto: checks, count and adjustment, average kept without cost, indexes, history; only adm2', async () => {
  assert.match(conferirAcerto(acerto({ empresa: '9' }), EMPRESAS, HOJE), /empresa/);
  assert.match(conferirAcerto(acerto({ tipoEstoque: '3' }), EMPRESAS, HOJE), /Retirado/);
  assert.match(conferirAcerto(acerto({ terceiro: '7' }), EMPRESAS, HOJE), /Próprio/);
  assert.match(conferirAcerto(acerto({ data: '2026-12-24' }), EMPRESAS, HOJE), /depois de hoje/);
  assert.match(conferirAcerto(acerto({ motivo: '' }), EMPRESAS, HOJE), /motivo/);
  assert.match(conferirAcerto(acerto({ quantidade: '12' }), EMPRESAS, HOJE), /saldo contado/);
  const { e, estoque } = montar({ produtos: { 10: cimento } });
  await recusa(estoque.acertar(undefined, acerto()), /Autenticação/);
  await recusa(estoque.acertar('erp', acerto()), /não autorizado/);
  await recusa(estoque.acertar('adm', acerto({ quantidade: 10 })), /não muda/);
  await recusa(estoque.acertar('adm', acerto({ data: '2026-03-18' })), /fechado até 18\/03\/2026/);
  assert.deepEqual(await estoque.acertar('adm', acerto()), { codigo: '1000000', saldo: 12 });
  const m = e.kardex['1000000'];
  assert.deepEqual([m.tipo, m.quantidade, m.saldoApos, m.custo, m.custoMedioApos, m.saldoInformado, m.chave, m.observacao], ['E', 2, 12, 2, 2, 12, '10|1|1|', 'Inventário']);
  assert.deepEqual([e.produtos[10].estoques[0].saldo, e.produtos[10].estoques[0].ultimaEntrada], [12, HOJE]);
  assert.equal(e.indices['produtos-2'][0].estoque, 12);
  assert.equal(e.indices['estoque-2'][0].saldo, 12);
  await estoque.acertar('adm', acerto({ modo: 'ajuste', quantidade: 12, custo: 4 }));
  assert.equal(e.produtos[10].estoques[0].custoMedio, 3, '12 at 2 and 12 at 4');
  await estoque.acertar('adm', acerto({ modo: 'ajuste', quantidade: -4 }));
  assert.deepEqual([e.kardex['1000002'].tipo, e.kardex['1000002'].custo, e.produtos[10].estoques[0].saldo], ['S', 3, 20]);
  assert.equal(e.contadores.kardex, 1000003);
  assert.equal(e.historico.length, 3);
});

test('acerto on a past date: the difference is against the balance of that day and the later movements are corrected', async () => {
  const depois = { codigo: '1000000', seq: 1000000, empresa: '1', produto: '10', tipoEstoque: '1', chave: '10|1|1|', data: '2026-12-20', tipo: 'S', quantidade: 4, saldoApos: 10, custo: 2, custoMedioApos: 2, origem: { tipo: 'manual' } };
  const { e, estoque } = montar({ produtos: { 10: cimento }, kardex: { 1000000: depois } });
  e.contadores.kardex = 1000001;
  // Em 10/12 havia 14 (hoje 10, com uma saída de 4 em 20/12); contou 15.
  assert.deepEqual(await estoque.acertar('adm', acerto({ data: '2026-12-10', quantidade: 15 })), { codigo: '1000001', saldo: 15 });
  assert.deepEqual([e.kardex['1000001'].quantidade, e.kardex['1000000'].saldoApos, e.produtos[10].estoques[0].saldo], [1, 11, 11]);
});

test('acerto of third-party stock opens its own balance; the undo of an acerto reverts balance and average, once', async () => {
  const { e, estoque } = montar({ produtos: { 10: cimento } });
  await estoque.acertar('adm', acerto({ tipoEstoque: '3', terceiro: '7', quantidade: 5 }));
  assert.deepEqual(e.produtos[10].estoques.map((l) => [l.tipo, l.cliente, l.saldo]), [['1', '', 10], ['3', '7', 5]]);
  assert.equal(e.indices['produtos-2'][0].estoque, 10, 'only the own stock counts in the product index');
  await recusa(estoque.acertar('adm', acerto({ tipoEstoque: '3', terceiro: '8' })), /pessoa 8/);
  await estoque.acertar('adm', acerto({ modo: 'ajuste', quantidade: 10, custo: 4 }));
  assert.equal(e.produtos[10].estoques[0].custoMedio, 3);
  await recusa(estoque.estornar('adm', { codigo: '1000001', motivo: '' }), /motivo/);
  await estoque.estornar('adm', { codigo: '1000001', motivo: 'digitado errado' });
  assert.deepEqual([e.produtos[10].estoques[0].saldo, e.produtos[10].estoques[0].custoMedio, e.kardex['1000002'].estornoDe], [10, 2, '1000001']);
  await recusa(estoque.estornar('adm', { codigo: '1000001', motivo: 'x' }), /já foi estornado/);
  await recusa(estoque.estornar('adm', { codigo: '1000002', motivo: 'x' }), /já é um estorno/);
});

test('negative balance: allowed by default, refused when the company blocks it', async () => {
  const livre = montar({ produtos: { 10: cimento } });
  assert.equal((await livre.estoque.acertar('adm', acerto({ modo: 'ajuste', quantidade: -15 }))).saldo, -5);
  const presa = montar({ produtos: { 10: cimento }, bloqueia: ['1'] });
  await recusa(presa.estoque.acertar('adm', acerto({ modo: 'ajuste', quantidade: -15 })), /Sem saldo de 10 - CIMENTO: há 10 e sairiam 15/);
  assert.equal(Object.keys(presa.e.kardex).length, 0);
});

test('contagem: checks, save, update stock with one acerto per divergence, reopen and delete', async () => {
  const c = { empresa: '1', tipoEstoque: '1', data: HOJE, itens: [{ produto: '10', quantidade: 7 }, { produto: '20', quantidade: 5 }] };
  assert.match(conferirContagem({ ...c, itens: [] }, EMPRESAS, HOJE), /pelo menos um/);
  assert.match(conferirContagem({ ...c, itens: [c.itens[0], c.itens[0]] }, EMPRESAS, HOJE), /repetido/);
  const { e, estoque } = montar({ produtos: { 10: cimento, 20: { codigo: '20', descricao: 'AÇO', estoques: [linha(5, 1)] } }, contagens: { 17: { codigo: '17', ...c, status: '3' } } });
  await recusa(estoque.gravarContagem('adm', { ...c, itens: [{ produto: '99', quantidade: 1 }] }), /produto 99/);
  const { codigo } = await estoque.gravarContagem('adm', c);
  assert.equal(codigo, '1000000');
  assert.equal(Object.keys(e.kardex).length, 0, 'saving does not touch the stock');
  assert.deepEqual(await estoque.atualizarContagem('adm', { codigo }), { codigo, acertos: 1 });
  assert.deepEqual([e.contagens[codigo].status, e.contagens[codigo].movimentos, e.produtos[10].estoques[0].saldo, e.kardex['1000000'].origem], ['3', ['1000000'], 7, { tipo: 'contagem', codigo }]);
  await recusa(estoque.atualizarContagem('adm', { codigo }), /já foi atualizado/);
  await recusa(estoque.gravarContagem('adm', { ...c, codigo }), /aberta/);
  await recusa(estoque.excluirContagem('adm', { codigo }), /reabra/);
  await estoque.excluirContagem('adm', { codigo, reabrir: true });
  assert.deepEqual([e.contagens[codigo].status, 'movimentos' in e.contagens[codigo], e.produtos[10].estoques[0].saldo], ['0', false, 10]);
  await estoque.excluirContagem('adm', { codigo });
  assert.equal(e.contagens[codigo], undefined);
  await recusa(estoque.excluirContagem('adm', { codigo: '17', reabrir: true }), /Elevor/);
});

const pilar = {
  codigo: '100', descricao: 'PILAR', estoques: [linha(1, 50)],
  formulacoes: [{ codigo: '5', padrao: true, itens: [{ componente: '10', quantidade: 4, perda: 0 }, { componente: '20', quantidade: 2, perda: 10 }] }],
};
const base = () => ({ produtos: { 10: { ...cimento, estoques: [linha(100, 2)] }, 20: { codigo: '20', descricao: 'AÇO', estoques: [linha(50, 5)] }, 100: pilar }, pedidos: { 55: { situacao: 'normal', itens: [{ item: 1, produto: '100' }, { item: 2, produto: '10' }] } } });
const novaOp = (x) => ({ empresa: '1', cliente: '7', produto: '100', formulacao: '', quantidade: 2, previsao: '2026-12-30', observacao: '', pedidos: [{ pedido: '55', item: 1 }], ...x });

test('OP: checks; the new one takes the formula, the next number after the largest and the first open status', async () => {
  assert.match(conferirProducao(novaOp({ quantidade: 0 }), EMPRESAS), /quantidade/);
  assert.match(conferirProducao(novaOp({ componentes: [{ produto: '100', quantidade: 1 }] }), EMPRESAS), /próprio produto/);
  const { e, producao } = montar({ ...base(), ops: { 1112: { codigo: '1112' } } });
  await recusa(producao.gravar('erp', novaOp()), /não autorizado/);
  await recusa(producao.gravar('adm', novaOp({ status: '1' })), /não pode nascer/);
  await recusa(producao.gravar('adm', novaOp({ pedidos: [{ pedido: '55', item: 2 }] })), /não é do produto 100/);
  await recusa(producao.gravar('adm', novaOp({ formulacao: '9' })), /não é deste produto/);
  assert.deepEqual(await producao.gravar('adm', novaOp()), { codigo: '1113' });
  const o = e.ops['1113'];
  assert.deepEqual([o.status, o.abertura, o.formulacao, o.estoqueAtualizado], ['0', HOJE, '5', false]);
  assert.deepEqual(o.componentes, [{ produto: '10', quantidade: 8, custoMedio: 2 }, { produto: '20', quantidade: 4.4, custoMedio: 5 }]);
  assert.deepEqual([e.indices.producoes[0].codigo, e.indices.producoes[0].nomeCliente, e.indices.producoes[0].pedidos], ['1113', 'Obra Exemplo', ['55']]);
  assert.equal(Object.keys(e.kardex).length, 0);
});

test('OP: finishing takes the components out and puts the product in at their cost; going back undoes everything', async () => {
  const { e, producao } = montar(base());
  const { codigo } = await producao.gravar('adm', novaOp({ componentes: [{ produto: '10', quantidade: 10 }, { produto: '20', quantidade: 0 }, { produto: '20', quantidade: 6 }] }));
  await recusa(producao.mudarStatus('adm', { codigo, status: '0' }), /já está em Aberto/);
  assert.deepEqual(await producao.mudarStatus('adm', { codigo, status: '2' }), { codigo, movimentos: 0, custo: null });
  assert.deepEqual(await producao.mudarStatus('adm', { codigo, status: '1' }), { codigo, movimentos: 3, custo: 25 });
  const saldo = (p) => [e.produtos[p].estoques[0].saldo, e.produtos[p].estoques[0].custoMedio];
  assert.deepEqual([saldo(10), saldo(20)], [[90, 2], [44, 5]]);
  assert.deepEqual(saldo(100), [3, 33.333333], '1 at 50 and 2 at 25');
  assert.deepEqual([e.ops[codigo].estoqueAtualizado, e.ops[codigo].fechamento, e.ops[codigo].componentes.map((c) => c.custoMedio)], [true, HOJE, [2, 5, 5]]);
  await recusa(producao.gravar('adm', novaOp({ codigo, quantidade: 3 })), /já foi atualizado/);
  await producao.gravar('adm', novaOp({ codigo, observacao: 'conferida' }));
  assert.deepEqual([e.ops[codigo].observacao, e.ops[codigo].componentes.length, e.ops[codigo].status], ['conferida', 3, '1']);
  await recusa(producao.excluir('adm', { codigo }), /movimentou o estoque/);
  assert.equal((await producao.mudarStatus('adm', { codigo, status: '0' })).movimentos, 3);
  assert.deepEqual([saldo(10), saldo(20)], [[100, 2], [50, 5]]);
  assert.equal(saldo(100)[0], 1);
  assert.equal(saldo(100)[1], 50, 'exactly the average before the OP');
  assert.deepEqual([e.ops[codigo].estoqueAtualizado, 'fechamento' in e.ops[codigo]], [false, false]);
  await producao.mudarStatus('adm', { codigo, status: '1' });
  assert.equal((await producao.cancelar('adm', { codigo, motivo: 'erro' })).movimentos, 3, 'the second round only undoes what is still standing');
  assert.deepEqual([saldo(10)[0], saldo(100)[0], e.ops[codigo].situacao, e.indices.producoes[0].situacao], [100, 1, 'cancelada', 'cancelada']);
  await recusa(producao.mudarStatus('adm', { codigo, status: '0' }), /cancelada/);
});

test('OP: cancelling one that came finished from Elevor undoes its Kardex; only the ERP ones without stock are deleted', async () => {
  const k = (seq, produto, tipo, quantidade, custo) => ({ codigo: String(seq), seq, empresa: '1', produto, tipoEstoque: '1', chave: `${produto}|1|1|`, data: '2026-03-10', tipo, quantidade, saldoApos: 0, custo, custoMedioApos: custo, origem: { tipo: 'producao', codigo: '900' } });
  // No Elevor a OP finalizou, voltou (10 e 11 anulam 8 e 9) e finalizou de novo.
  const kardex = Object.fromEntries([k(8, '10', 'S', 8, 2), k(9, '100', 'E', 2, 8), k(10, '100', 'S', 2, 8), k(11, '10', 'E', 8, 2), k(12, '10', 'S', 8, 2), k(13, '100', 'E', 2, 8)].map((m) => [m.codigo, m]));
  assert.deepEqual(semEstorno(Object.values(kardex)).map((m) => m.seq), [12, 13]);
  const op = { codigo: '900', empresa: '1', produto: '100', quantidade: 2, status: '1', situacao: 'normal', abertura: '2026-03-09', fechamento: '2026-03-10', estoqueAtualizado: true, tipoEstoqueProduto: '1', tipoEstoqueComponentes: '1', componentes: [{ produto: '10', quantidade: 8, custoMedio: 2 }], pedidos: [], importadoEm: 'x' };
  const { e, producao } = montar({ ...base(), kardex, ops: { 900: op } });
  await recusa(producao.cancelar('adm', { codigo: '900' }), /motivo/);
  assert.equal((await producao.cancelar('adm', { codigo: '900', motivo: 'teste' })).movimentos, 2);
  assert.deepEqual([e.produtos[10].estoques[0].saldo, e.produtos[100].estoques[0].saldo], [108, -1]);
  const { codigo } = await producao.gravar('adm', novaOp());
  assert.equal(codigo, '901');
  await producao.excluir('adm', { codigo });
  assert.deepEqual([e.ops[codigo], e.indices.producoes.map((i) => i.codigo)], [undefined, ['900']]);
});

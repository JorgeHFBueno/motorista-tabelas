import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplicarNoSaldo, conferirBaixa, createErpBaixasService, rateioDoMovimento } from '../lib/erpBaixas.js';

const funcionarios = { adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } };
const m = (itens) => new Map(itens.map((i) => [i.codigo, i]));
const catalogos = { contas: m([{ codigo: '5', descricao: 'SICREDI' }, { codigo: '1', descricao: 'CAIXA' }]), meios: m([{ codigo: '3', descricao: 'PIX' }]) };
const titulo = (codigo, extra = {}) => ({
  codigo, tipo: 'P', empresa: '1', pessoa: '508', nomePessoa: 'AÇOS TESTE LTDA', numero: 'NF 4525', sequencia: Number(codigo.slice(-1)) || 1, parcelas: 2, grupo: '1000000',
  tipoDocumento: '1', situacao: '1', emissao: '2026-12-01', vencimento: '2026-12-20', programacao: '', valor: 1000, historico: '', linhaDigitavel: '', banco: '', meio: '',
  condicao: '', descontoPontualidade: 0, multa: 0, juros: 0, competencia: '', referencia: { tipo: '', numero: '' },
  rateio: [{ plano: '94', centro: '4', subcentro: '109', valor: 600 }, { plano: '94', centro: '5', subcentro: '', valor: 400 }],
  baixas: [], saldo: 1000, situacaoFinanceira: 'aberto', cancelamento: null, ...extra,
});
const entrada = (t) => ({ codigo: t.codigo, vencimento: t.vencimento, saldo: t.saldo });

function montar({ titulos = {}, saldos = {}, recibos = {}, movimentos = {}, contadores = {} } = {}) {
  const e = { titulos: structuredClone(titulos), saldos: structuredClone(saldos), recibos: structuredClone(recibos), movimentos: structuredClone(movimentos),
    contadores: { ...contadores }, abertos: { P: Object.values(titulos).map(entrada), R: [] }, historico: [] };
  const service = createErpBaixasService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async catalogos() { return catalogos; },
    async transacao(fn) {
      const pend = [];
      let gravou = false;
      const ler = (f) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(f() ?? null); };
      const grava = (f) => { gravou = true; pend.push(f); };
      const r = await fn({
        async lerTitulo(c) { return ler(() => e.titulos[c]); },
        async lerRecibo(c) { return ler(() => e.recibos[c]); },
        async lerMovimento(c) { return ler(() => e.movimentos[c]); },
        async lerContador(n) { return ler(() => e.contadores[n]); },
        async lerSaldos(conta) { return ler(() => e.saldos[conta] ?? {}); },
        async lerAbertos(tipo) { return ler(() => e.abertos[tipo]); },
        gravarTitulo(t) { grava(() => { e.titulos[t.codigo] = t; }); },
        gravarRecibo(r) { grava(() => { e.recibos[r.codigo] = r; }); },
        apagarRecibo(c) { grava(() => { delete e.recibos[c]; }); },
        gravarMovimento(x) { grava(() => { e.movimentos[x.codigo] = x; }); },
        apagarMovimento(c) { grava(() => { delete e.movimentos[c]; }); },
        gravarContador(n, v) { grava(() => { e.contadores[n] = v; }); },
        gravarSaldos(conta, meses) { grava(() => { e.saldos[conta] = meses; }); },
        gravarAbertos(tipo, itens) { grava(() => { e.abertos[tipo] = itens; }); },
        gravarHistorico(h) { grava(() => e.historico.push(h)); },
      });
      for (const f of pend) f();
      return r;
    },
  }, () => '2026-12-10');
  return { e, service };
}
const pedido = (itens, extra = {}) => ({ conta: '5', data: '2026-12-10', meio: '3', historico: '', itens, ...extra });

test('aplicarNoSaldo: the month and every later month move; a new month starts from the previous balance; negative undoes', () => {
  const meses = { '2026-10': { entradas: 100, saidas: 0, saldo: 100 }, '2026-12': { entradas: 0, saidas: 30, saldo: 70 } };
  const r = aplicarNoSaldo(meses, '2026-11', 50, 0);
  assert.deepEqual(r['2026-11'], { entradas: 50, saidas: 0, saldo: 150 });
  assert.equal(r['2026-12'].saldo, 120);
  assert.equal(r['2026-10'].saldo, 100);
  assert.deepEqual(aplicarNoSaldo(r, '2026-11', -50, 0)['2026-12'], meses['2026-12']);
  assert.equal(meses['2026-12'].saldo, 70, 'does not change the input');
});

test('rateioDoMovimento: the principal split like each title and summed by plan, centre and sub-centre', () => {
  const r = rateioDoMovimento([{ valor: 500, rateio: titulo('1').rateio }, { valor: 1000, rateio: titulo('2').rateio }]);
  assert.deepEqual(r, [{ plano: '94', centro: '4', subcentro: '109', valor: 900 }, { plano: '94', centro: '5', subcentro: '', valor: 600 }]);
});

test('conferirBaixa: account, date (not in the future), items and values', () => {
  const ok = conferirBaixa(pedido([{ titulo: '1', valor: '1.000,00', juros: 5 }]), catalogos, '2026-12-10');
  assert.equal(typeof ok, 'object');
  assert.equal(ok.itens[0].valor, 1000);
  assert.match(conferirBaixa(pedido([{ titulo: '1', valor: 10 }], { conta: '9' }), catalogos, '2026-12-10'), /conta/);
  assert.match(conferirBaixa(pedido([{ titulo: '1', valor: 10 }], { data: '2026-12-11' }), catalogos, '2026-12-10'), /depois de hoje/);
  assert.match(conferirBaixa(pedido([{ titulo: '1', valor: 10 }], { data: '2616-02-02' }), catalogos, '2026-12-10'), /Data inválida/);
  assert.match(conferirBaixa(pedido([]), catalogos, '2026-12-10'), /ao menos um/);
  assert.match(conferirBaixa(pedido([{ titulo: '1', valor: 10 }, { titulo: '1', valor: 5 }]), catalogos, '2026-12-10'), /duas vezes/);
  assert.match(conferirBaixa(pedido([{ titulo: '1', valor: 0 }]), catalogos, '2026-12-10'), /valor/);
  assert.match(conferirBaixa(pedido([{ titulo: '1', valor: 10, desconto: 11 }]), catalogos, '2026-12-10'), /desconto/);
  assert.match(conferirBaixa(pedido([{ titulo: '1', valor: 10 }], { meio: '99' }), catalogos, '2026-12-10'), /Meio/);
});

test('erpBaixar: only an active adm2', async () => {
  const { service } = montar({ titulos: { 1000000: titulo('1000000') } });
  await assert.rejects(service.baixar(undefined, pedido([{ titulo: '1000000', valor: 10 }])), (x) => x.code === 'unauthenticated');
  await assert.rejects(service.baixar('erp', pedido([{ titulo: '1000000', valor: 10 }])), (x) => x.code === 'permission-denied');
});

test('erpBaixar: one receipt pays two titles, with ONE bank movement for the net total, balances, open list and history', async () => {
  const { e, service } = montar({
    titulos: { 1000000: titulo('1000000'), 1000001: titulo('1000001', { vencimento: '2027-01-20' }) },
    saldos: { 5: { '2026-11': { entradas: 0, saidas: 0, saldo: 5000 } } },
  });
  const r = await service.baixar('adm', pedido([{ titulo: '1000000', valor: 1000, juros: 10, multa: 2 }, { titulo: '1000001', valor: 400, desconto: 5 }]));
  assert.deepEqual(r, { recibo: '1000000', movimento: '1000000', total: 1407 });
  const a = e.titulos[1000000], b = e.titulos[1000001];
  assert.equal(a.saldo, 0); assert.equal(a.situacaoFinanceira, 'baixado');
  assert.equal(b.saldo, 600); assert.equal(b.situacaoFinanceira, 'parcial');
  assert.deepEqual(a.baixas, [{ recibo: '1000000', data: '2026-12-10', conta: '5', valor: 1000, juros: 10, multa: 2, desconto: 0 }]);
  const rec = e.recibos[1000000];
  assert.equal(rec.total, 1407); assert.equal(rec.valor, 1400); assert.equal(rec.juros, 10); assert.equal(rec.multa, 2); assert.equal(rec.desconto, 5);
  assert.deepEqual(rec.titulos, ['1000000', '1000001']);
  assert.match(rec.historico, /^Pagamento NF 4525\/0, NF 4525\/1 - AÇOS TESTE LTDA$|^Pagamento NF 4525/);
  const mov = e.movimentos[1000000];
  assert.equal(mov.natureza, 'S'); assert.equal(mov.valor, 1407); assert.equal(mov.conta, '5');
  assert.deepEqual(mov.origem, { tipo: 'recibo', codigo: '1000000' });
  assert.deepEqual(mov.baixas, [{ titulo: '1000000', valor: 1012 }, { titulo: '1000001', valor: 395 }]);
  // O principal pelos planos do título; juros e multa no 226 e o desconto, negativo, no 215: o rateio soma o líquido.
  assert.equal(mov.rateio.filter((l) => l.plano === '94').reduce((s, l) => s + l.valor, 0), 1400);
  assert.equal(Math.round(mov.rateio.filter((l) => l.plano === '226').reduce((s, l) => s + l.valor, 0) * 100) / 100, 12);
  assert.equal(Math.round(mov.rateio.filter((l) => l.plano === '215').reduce((s, l) => s + l.valor, 0) * 100) / 100, -5);
  assert.equal(Math.round(mov.rateio.reduce((s, l) => s + l.valor, 0) * 100) / 100, 1407);
  assert.deepEqual(e.saldos[5]['2026-12'], { entradas: 0, saidas: 1407, saldo: 3593 });
  assert.deepEqual(e.abertos.P.map((i) => i.codigo), ['1000001']);
  assert.equal(e.abertos.P[0].saldo, 600);
  assert.equal(e.contadores.recibos, 1000001); assert.equal(e.contadores.movimentos, 1000001);
  assert.deepEqual(e.historico.map((h) => `${h.colecao}:${h.acao}`), ['erp-titulos:baixa', 'erp-titulos:baixa', 'erp-recibos:inclusao', 'erp-movimentos:inclusao']);
});

test('erpBaixar: refuses more than the balance, cancelled or settled titles, other company or type, and a missing title', async () => {
  const { e, service } = montar({ titulos: {
    1: titulo('1'), 2: titulo('2', { cancelamento: { motivo: 'x' }, saldo: 0, situacaoFinanceira: 'cancelado' }), 3: titulo('3', { saldo: 0, situacaoFinanceira: 'baixado' }),
    4: titulo('4', { empresa: '2' }), 5: titulo('5', { tipo: 'R' }),
  } });
  const antes = structuredClone(e);
  await assert.rejects(service.baixar('adm', pedido([{ titulo: '1', valor: 1000.01 }])), /passa do saldo/);
  await assert.rejects(service.baixar('adm', pedido([{ titulo: '2', valor: 1 }])), /cancelado/);
  await assert.rejects(service.baixar('adm', pedido([{ titulo: '3', valor: 1 }])), /já está baixado/);
  await assert.rejects(service.baixar('adm', pedido([{ titulo: '1', valor: 1 }, { titulo: '4', valor: 1 }])), /uma empresa só/);
  await assert.rejects(service.baixar('adm', pedido([{ titulo: '1', valor: 1 }, { titulo: '5', valor: 1 }])), /só títulos a pagar/);
  await assert.rejects(service.baixar('adm', pedido([{ titulo: '9', valor: 1 }])), (x) => x.code === 'not-found');
  assert.deepEqual(e, antes, 'nothing was written');
});

test('erpBaixar: a receivable is an inflow; the code skips one already taken', async () => {
  const { e, service } = montar({ titulos: { 7: titulo('7', { tipo: 'R' }) }, recibos: { 1000000: { codigo: '1000000' } } });
  const r = await service.baixar('adm', pedido([{ titulo: '7', valor: 250 }], { historico: 'PIX do cliente' }));
  assert.equal(r.recibo, '1000001');
  assert.equal(e.movimentos[r.movimento].natureza, 'E');
  assert.equal(e.movimentos[r.movimento].historico, 'PIX do cliente');
  assert.deepEqual(e.saldos[5]['2026-12'], { entradas: 250, saidas: 0, saldo: 250 });
});

test('erpBaixaExcluir: undoes the whole receipt — titles, movement, balances, open list — and refuses a reconciled one', async () => {
  const { e, service } = montar({
    titulos: { 1000000: titulo('1000000'), 1000001: titulo('1000001') },
    saldos: { 5: { '2026-11': { entradas: 0, saidas: 0, saldo: 5000 }, '2027-01': { entradas: 0, saidas: 0, saldo: 5000 } } },
  });
  const antesSaldos = structuredClone(e.saldos);
  const { recibo, movimento } = await service.baixar('adm', pedido([{ titulo: '1000000', valor: 1000 }, { titulo: '1000001', valor: 300, juros: 3 }]));
  assert.equal(e.saldos[5]['2027-01'].saldo, 3697);
  assert.deepEqual(await service.excluir('adm', { recibo }), { recibo, titulos: ['1000000', '1000001'] });
  for (const c of ['1000000', '1000001']) {
    assert.equal(e.titulos[c].saldo, 1000); assert.equal(e.titulos[c].situacaoFinanceira, 'aberto'); assert.deepEqual(e.titulos[c].baixas, []);
  }
  assert.equal(e.recibos[recibo], undefined); assert.equal(e.movimentos[movimento], undefined);
  assert.equal(e.saldos[5]['2027-01'].saldo, antesSaldos[5]['2027-01'].saldo);
  assert.deepEqual(e.saldos[5]['2026-12'], { entradas: 0, saidas: 0, saldo: 5000 });
  assert.deepEqual(e.abertos.P.map((i) => i.codigo).sort(), ['1000000', '1000001']);
  assert.ok(e.historico.some((h) => h.colecao === 'erp-recibos' && h.acao === 'exclusao' && h.antes.total === 1303));

  const outro = await service.baixar('adm', pedido([{ titulo: '1000000', valor: 10 }]));
  e.movimentos[outro.movimento].conciliacao = { codigo: '1' };
  await assert.rejects(service.excluir('adm', { recibo: outro.recibo }), /conciliado/);
  await assert.rejects(service.excluir('adm', { recibo: '42' }), (x) => x.code === 'not-found');
  await assert.rejects(service.excluir('adm', { recibo: 'x' }), (x) => x.code === 'invalid-argument');
});

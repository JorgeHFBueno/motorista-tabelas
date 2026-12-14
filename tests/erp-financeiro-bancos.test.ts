// Bancos/Caixa (parte 3) e conciliação (parte 4) do ERP com dados reais (Módulo 2 — Financeiro, 2026-12-11): as regras puras de
// /erp/bancos e /erp/financeiro/conciliacao (npm run test:erp-financeiro-bancos). As Functions têm os testes delas
// (functions/test/erpMovimentos.test.mjs e erpConciliacao.test.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buscaDoExtrato, filtroExtratoVazio, mesAnterior, montarExtrato, pedidoLancamento, pedidoTransferencia, saldoNoFimDe, saldosDasContas, type MovimentoErp,
} from '../src/features/erp/financeiro/bancosRegras';
import {
  casaComRegra, lancamentoDaRegra, lerOfx, montarGrade, paraImportar, regraDaLinha, situacaoDoDia, sugestoes, type LinhaExtratoErp,
} from '../src/features/erp/financeiro/conciliacaoRegras';

const mov = (codigo: string, data: string, natureza: 'E' | 'S', valor: number, x: Partial<MovimentoErp> = {}): MovimentoErp => ({
  codigo, conta: '5', empresa: '1', data, natureza, valor, historico: 'TARIFA', documento: '', pessoa: '', nomePessoa: '',
  origem: { tipo: 'lancamento', codigo }, rateio: [{ plano: '300', centro: '2', subcentro: '', valor }], conciliacao: null, ...x,
});
const meses = { '2026-10': { entradas: 1000, saidas: 0, saldo: 1000 }, '2026-12': { entradas: 0, saidas: 0, saldo: 0 } };

test('Saldos: end-of-month balance falls back to the last month with movement', () => {
  assert.equal(saldoNoFimDe(meses, '2026-11'), 1000);
  assert.equal(saldoNoFimDe(meses, '2026-09'), 0);
  assert.equal(mesAnterior('2027-01'), '2026-12');
  assert.equal(mesAnterior('2026-12'), '2026-11');
});

test('Extrato: with an account, the previous balance adds the month movements before the start, then a running balance', () => {
  const f = { ...filtroExtratoVazio('2026-12-11'), conta: '5', de: '2026-12-05', ate: '2026-12-11' };
  assert.deepEqual(buscaDoExtrato(f), { conta: '5', de: '2026-12-01', ate: '2026-12-11' });
  const movs = [mov('3', '2026-12-10', 'S', 50), mov('1', '2026-12-02', 'E', 200), mov('2', '2026-12-05', 'S', 30), mov('4', '2026-12-10', 'E', 5, { conta: '1' })];
  const r = montarExtrato(movs, f, { '2026-11': { entradas: 0, saidas: 0, saldo: 1000 } });
  assert.equal(r.comSaldo, true);
  assert.equal(r.saldoAnterior, 1200);
  assert.deepEqual(r.linhas.map((l) => `${l.codigo}:${l.saldo}`), ['2:1170', '3:1120']);
  assert.equal(r.saldoFinal, 1120);
  assert.equal(r.total, -80);
});

test('Extrato: "Mais Opções" filters drop the running balance; without an account, up to 3 months', () => {
  const f = { ...filtroExtratoVazio('2026-12-11'), conta: '5', de: '2026-12-01', tipo: 'saida' as const };
  const movs = [mov('1', '2026-12-02', 'E', 200), mov('2', '2026-12-05', 'S', 30, { historico: 'IOF', rateio: [{ plano: '301', centro: '', subcentro: '', valor: 30 }] })];
  const r = montarExtrato(movs, f, {});
  assert.equal(r.comSaldo, false);
  assert.deepEqual(r.linhas.map((l) => l.codigo), ['2']);
  assert.deepEqual(montarExtrato(movs, { ...f, tipo: 'ambos', plano: '300' }, {}).linhas.map((l) => l.codigo), ['1']);
  assert.deepEqual(montarExtrato(movs, { ...f, tipo: 'ambos', texto: 'iof' }, {}).linhas.map((l) => l.codigo), ['2']);
  assert.deepEqual(montarExtrato(movs, { ...f, tipo: 'ambos', valorDe: '100' }, {}).linhas.map((l) => l.codigo), ['1']);
  assert.match(buscaDoExtrato({ ...filtroExtratoVazio('2026-12-11'), de: '2026-01-01' }) as string, /3 meses/);
  assert.match(buscaDoExtrato({ ...filtroExtratoVazio('2026-12-11'), de: '2026-12-12' }) as string, /depois do fim/);
});

test('Lançamento e transferência: the request to the Function or the first problem', () => {
  const f = { conta: '5', data: '2026-12-11', natureza: 'S' as const, valor: '12,90', historico: ' TARIFA PIX ', documento: '', plano: '300', centro: '2', subcentro: '', saldoInicial: false };
  assert.deepEqual(pedidoLancamento(f, '2026-12-11'), { tipo: 'lancamento', conta: '5', data: '2026-12-11', natureza: 'S', valor: 12.9, historico: 'TARIFA PIX', documento: '',
    plano: '300', centro: '2', subcentro: '', saldoInicial: false });
  assert.match(pedidoLancamento({ ...f, plano: '' }, '2026-12-11') as string, /plano/);
  assert.equal((pedidoLancamento({ ...f, plano: '', saldoInicial: true }, '2026-12-11') as Record<string, unknown>).plano, '');
  assert.match(pedidoLancamento({ ...f, data: '2026-12-12' }, '2026-12-11') as string, /depois de hoje/);
  assert.match(pedidoLancamento({ ...f, valor: '' }, '2026-12-11') as string, /valor/);
  const t = { data: '2026-12-11', valor: '1.000,00', origem: '5', destino: '1', documento: '', historico: 'TRANSF' };
  assert.equal((pedidoTransferencia(t, '2026-12-11') as Record<string, unknown>).valor, 1000);
  assert.match(pedidoTransferencia({ ...t, destino: '5' }, '2026-12-11') as string, /mesma conta/);
});

test('Saldos tab: active accounts and those with movement, with the end-of-month balance', () => {
  const contas = [{ codigo: '5', descricao: 'SICREDI', empresa: '1', ativo: '1' }, { codigo: '12', descricao: 'ARQUIVO', empresa: '1', ativo: '' }, { codigo: '9', descricao: 'VELHA', empresa: '1', ativo: '' }];
  const r = saldosDasContas(contas, { 5: meses, 9: { '2026-10': { entradas: 0, saidas: 10, saldo: -10 } } }, '2026-11');
  assert.deepEqual(r.map((l) => `${l.codigo}:${l.saldo}:${l.ultimoMes}`), ['5:1000:2026-10', '9:-10:2026-10']);
});

// Parte 4: extrato do banco e conciliação (conciliacaoRegras.ts).
const ext = (codigo: string, data: string, valor: number, x: Partial<LinhaExtratoErp> = {}): LinhaExtratoErp => ({
  codigo, conta: '5', data, valor, historico: 'PAGTO', documento: '', fitid: codigo, conciliacao: null, ignorado: false, ...x,
});

test('Conciliação: suggestions pair the same signed value within 3 days, the closest first, each movement once', () => {
  const movs = [mov('1', '2026-12-01', 'S', 250), mov('2', '2026-12-05', 'S', 250), mov('3', '2026-12-05', 'E', 250), mov('4', '2026-12-05', 'S', 99, { conciliacao: '9' })];
  const pares = sugestoes([ext('a', '2026-12-05', -250), ext('b', '2026-12-04', -250), ext('c', '2026-12-05', 250), ext('d', '2026-12-05', -99), ext('e', '2026-12-05', -250, { ignorado: true })], movs);
  assert.deepEqual(pares.map((s) => `${s.extratos.map((x) => x.codigo).join()}:${s.mv.codigo}`).sort(), ['a:2', 'b:1', 'c:3'], 'd is already reconciled and e is ignored');
});

test('Conciliação: a receipt with several titles is suggested with one bank line per title, only when all are there', () => {
  const recibo = (codigo: string, data: string, valores: number[], x: Partial<MovimentoErp> = {}) => mov(codigo, data, 'S', valores.reduce((a, b) => a + b, 0), {
    origem: { tipo: 'recibo', codigo }, baixas: valores.map((valor, i) => ({ titulo: String(i), valor })), ...x });
  const nomes = (ex: LinhaExtratoErp[], movs: MovimentoErp[]) => sugestoes(ex, movs).map((s) => `${s.extratos.map((x) => x.codigo).join('+')}:${s.mv.codigo}`).sort();
  const banco = [ext('a', '2026-12-05', -100), ext('b', '2026-12-05', -50.5), ext('c', '2026-12-06', -100), ext('d', '2026-12-05', 50.5)];
  // Dois títulos do mesmo valor usam linhas diferentes; a entrada de 50,50 não serve para uma saída.
  assert.deepEqual(nomes(banco, [recibo('1', '2026-12-05', [100, 50.5, 100])]), ['a+b+c:1']);
  // Falta uma linha: nada pela metade.
  assert.deepEqual(nomes(banco, [recibo('1', '2026-12-05', [100, 50.5, 70])]), []);
  // O banco mostrou um valor só: casa pelo total.
  assert.deepEqual(nomes([ext('t', '2026-12-05', -150.5)], [recibo('1', '2026-12-05', [100, 50.5])]), ['t:1']);
  // O recibo inteiro vem antes do lançamento solto do mesmo valor, que fica com a linha que sobra.
  assert.deepEqual(nomes(banco, [mov('9', '2026-12-05', 'S', 100), recibo('1', '2026-12-05', [100, 50.5])]), ['a+b:1', 'c:9']);
  // Longe demais (mais de 3 dias).
  assert.deepEqual(nomes(banco, [recibo('1', '2026-12-12', [100, 50.5])]), []);
  // Na grade, o lançamento fica ao lado da primeira linha e o grupo aparece junto, no dia dela.
  const g = montarGrade('2026-12-05', '2026-12-06', '2026-12-11', banco, [recibo('1', '2026-12-05', [100, 50.5, 100])], 0);
  assert.deepEqual(g.map((l) => `${l.tipo}:${l.ex?.codigo ?? ''}:${l.mv?.codigo ?? ''}:${l.grupo?.length ?? ''}`), ['sug:a:1:3', 'sug:b::', 'sug:c::', 'ex:d::', 'saldo:::', 'saldo:::']);
});

test('Conciliação: the grid groups a reconciliation, then suggestion, bank-only, ignored and system-only, with day balances', () => {
  const movs = [mov('1', '2026-12-02', 'S', 1000, { conciliacao: 'K' }), mov('2', '2026-12-02', 'S', 500, { conciliacao: 'K' }), mov('3', '2026-12-03', 'S', 30), mov('4', '2026-12-03', 'E', 7)];
  const extrato = [ext('a', '2026-12-02', -1500, { conciliacao: 'K' }), ext('b', '2026-12-03', -30), ext('c', '2026-12-03', -1.5), ext('d', '2026-12-03', -9, { ignorado: true })];
  const g = montarGrade('2026-12-01', '2026-12-05', '2026-12-11', extrato, movs, 2000);
  assert.deepEqual(g.map((l) => `${l.tipo}:${l.ex?.codigo ?? ''}:${l.mv?.codigo ?? ''}`), [
    'conc:a:1', 'conc::2', 'saldo::', 'sug:b:3', 'ex:c:', 'ig:d:', 'mv::4', 'saldo::',
  ]);
  const saldos = g.filter((l) => l.tipo === 'saldo');
  assert.deepEqual(saldos.map((l) => [l.dia, l.saldoEx, l.saldoMv]), [['2026-12-02', 500, 500], ['2026-12-03', 468.5, 477]]);
});

test('Regras da conciliação: a line matches everything filled in, the lowest code wins, ignored lines and existing pairs come first', () => {
  const regra = (codigo: string, x: Record<string, string> = {}) => ({
    codigo, texto: 'TARIFA', documento: '', conta: '', valorDe: '', valorAte: '', dataDe: '', dataAte: '', valePara: 'A', plano: '227', centro: '2', historico: '', ativo: '1', ...x });
  const x = ext('a', '2026-12-05', -1.8, { historico: 'Tarifa com r liquidação', documento: 'COB1' });
  assert.ok(casaComRegra(x, regra('1')));
  assert.ok(casaComRegra(x, regra('1', { texto: 'LIQUIDACAO', documento: 'cob1', conta: '5', valorDe: '1.8', valorAte: '1.8', dataDe: '2026-12-01', dataAte: '2026-12-05', valePara: 'S' })));
  for (const n of [{ texto: 'IOF' }, { documento: 'COB' }, { conta: '7' }, { valePara: 'E' }, { valorDe: '2' }, { valorAte: '1.5' }, { dataDe: '2026-12-06' }, { dataAte: '2026-12-04' }, { ativo: '' }, { texto: '' }]) {
    assert.equal(casaComRegra(x, regra('1', n)), false, JSON.stringify(n));
  }
  const lancar = [regra('10', { plano: '1' }), regra('9', { plano: '2', historico: 'TARIFA BANCÁRIA' })];
  assert.equal(regraDaLinha(x, { lancar, ignorar: [] })?.codigo, '9');
  assert.equal(regraDaLinha(x, { lancar, ignorar: [regra('1', { documento: 'COB1' })] }), null);
  assert.deepEqual(lancamentoDaRegra(x, lancar[1]), { plano: '2', centro: '2', subcentro: '', historico: 'TARIFA BANCÁRIA' });
  assert.equal(lancamentoDaRegra(x, lancar[0]).historico, 'Tarifa com r liquidação', 'no text in the rule: the statement one');
  // Na grade: o que já tem lançamento é sugestão, não regra.
  const banco = [x, ext('b', '2026-12-05', -9, { historico: 'TARIFA' }), ext('c', '2026-12-05', -5, { historico: 'PIX' })];
  const g = montarGrade('2026-12-05', '2026-12-05', '2026-12-11', banco, [mov('1', '2026-12-05', 'S', 9)], 0, { lancar, ignorar: [] });
  assert.deepEqual(g.map((l) => `${l.tipo}:${l.ex?.codigo ?? ''}:${l.regra?.codigo ?? ''}`), ['regra:a:9', 'sug:b:', 'ex:c:', 'saldo::']);
});

test('Conciliação Resumida: ok when every line is reconciled or ignored and every movement reconciled', () => {
  const movs = [mov('1', '2026-12-02', 'S', 10, { conciliacao: 'K' }), mov('2', '2026-12-03', 'S', 5)];
  const extrato = [ext('a', '2026-12-02', -10, { conciliacao: 'K' }), ext('b', '2026-12-02', -1, { ignorado: true })];
  assert.equal(situacaoDoDia('5', '2026-12-02', extrato, movs), 'ok');
  assert.equal(situacaoDoDia('5', '2026-12-03', extrato, movs), 'pendente');
  assert.equal(situacaoDoDia('5', '2026-12-04', extrato, movs), null);
});

test('OFX: reads SGML transactions and sends only what the Function checks', () => {
  const ofx = 'OFXHEADER:100\n<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261205120000[-3:BRT]<TRNAMT>-250.00<FITID>2026120500001<CHECKNUM>123<MEMO>Pagto boleto Acos\n</STMTTRN>'
    + '<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261211<TRNAMT>-12,90<FITID>2<MEMO>Tar pix</STMTTRN></BANKTRANLIST></OFX>';
  assert.deepEqual(paraImportar(lerOfx(ofx)), [
    { data: '2026-12-05', valor: -250, fitid: '2026120500001', documento: '123', historico: 'PAGTO BOLETO ACOS' },
    { data: '2026-12-11', valor: -12.9, fitid: '2', documento: '', historico: 'TAR PIX' },
  ]);
  assert.throws(() => lerOfx('nada'), /não é um extrato OFX/);
});

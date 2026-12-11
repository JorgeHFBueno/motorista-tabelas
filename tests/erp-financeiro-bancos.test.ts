// Bancos/Caixa do ERP com dados reais (Módulo 2 — Financeiro, parte 3, 2026-12-11): as regras puras de /erp/bancos
// (npm run test:erp-financeiro-bancos). A Function tem os testes dela (functions/test/erpMovimentos.test.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buscaDoExtrato, filtroExtratoVazio, mesAnterior, montarExtrato, pedidoLancamento, pedidoTransferencia, saldoNoFimDe, saldosDasContas, type MovimentoErp,
} from '../src/features/erp/financeiro/bancosRegras';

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

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SEM_FILTROS_DDA, atrasado, canceladasParadas, documentoBr, linhas, pendenciasErp, pertoDeVencer, porFornecedor, quemCobra, resumoEmpresas, somar, somarDias, titulosDeCancelada, titulosErp, valorDoBoleto,
  type BoletoDda, type RetratoDda,
} from '../src/features/escritorio/ddaDominio';

// Escritório › DDA (2026-12-21; The Manuscript, 25_ESCRITORIO.md). Dados sintéticos.
const hoje = '2026-12-22';
const b = (id: string, extra: Partial<BoletoDda> = {}): BoletoDda => ({
  id, fornecedor: { nome: 'Fornecedor Sintético A', documento: '12345678000199' }, sacador: null, valor: 100, vencimento: '2026-12-28', numero: '', ...extra,
});
const retrato = (): RetratoDda => ({
  versao: 1, geradoEm: '2026-12-22T04:16:10-03:00', enviadoEm: '2026-12-22 04:16:12',
  empresas: [
    {
      nome: 'Empresa A', convenio: 'AB12', arquivo: 'AB12202612220000.TXT', dia: '2026-12-22', anterior: '2026-12-21',
      boletos: [
        b('a1', { vencimento: '2026-12-20', valor: 50 }),
        b('a2', { vencimento: '2026-12-22', valor: 200, numero: 'NF 77' }),
        b('a3', { vencimento: '2027-01-15', valor: 300.1, fornecedor: { nome: 'Concreto Ágil', documento: '11222333000144' } }),
      ],
      saiu: [b('a0', { vencimento: '2026-12-21', valor: 80 })],
    },
    {
      nome: 'Empresa B', convenio: 'CD34', arquivo: 'CD34202612220000.TXT', dia: '2026-12-22', anterior: null,
      boletos: [b('b1', { vencimento: '2026-12-29', valor: 10.05, sacador: { nome: 'Loja Sintética', documento: '99888777000166' } })],
      saiu: [],
    },
  ],
});

test('dda: CNPJ with punctuation; hidden CPF stays hidden; a zero value means no fixed value in the DDA', () => {
  assert.equal(documentoBr('12345678000199'), '12.345.678/0001-99');
  assert.equal(documentoBr('CPF oculto'), 'CPF oculto');
  const reais = (n: number) => `R$ ${n}`;
  assert.equal(valorDoBoleto(10, reais), 'R$ 10');
  assert.equal(valorDoBoleto(0, reais), 'sem valor no DDA');
});

test('dda: the seller (sacador) shows in parentheses when the charge comes from another company', () => {
  const r = retrato();
  assert.equal(quemCobra(r.empresas[1].boletos[0]), 'Fornecedor Sintético A (Loja Sintética)');
  assert.equal(quemCobra(r.empresas[0].boletos[0]), 'Fornecedor Sintético A');
});

test('dda: lines join the companies, filter by company and by search (accents ignored, CNPJ by digits) and sort by due date', () => {
  const r = retrato();
  assert.deepEqual(linhas(r, 'boletos', SEM_FILTROS_DDA).map((x) => x.id), ['a1', 'a2', 'b1', 'a3']);
  assert.deepEqual(linhas(r, 'boletos', { empresa: 'Empresa B', busca: '' }).map((x) => x.id), ['b1']);
  assert.deepEqual(linhas(r, 'boletos', { empresa: '', busca: 'agil' }).map((x) => x.id), ['a3']);
  assert.deepEqual(linhas(r, 'boletos', { empresa: '', busca: '11.222.333' }).map((x) => x.id), ['a3']);
  assert.deepEqual(linhas(r, 'boletos', { empresa: '', busca: 'loja' }).map((x) => x.id), ['b1']);
  assert.deepEqual(linhas(r, 'boletos', { empresa: '', busca: 'nf 77' }).map((x) => x.id), ['a2']);
  assert.deepEqual(linhas(r, 'saiu', SEM_FILTROS_DDA).map((x) => x.id), ['a0']);
  assert.equal(linhas(r, 'boletos', SEM_FILTROS_DDA)[0].empresa, 'Empresa A');
});

test('dda: overdue before today; due from today up to today + days', () => {
  const xs = linhas(retrato(), 'boletos', SEM_FILTROS_DDA);
  const { vencidos, proximos } = pertoDeVencer(xs, hoje, 7);
  assert.deepEqual(vencidos.map((x) => x.id), ['a1']);
  assert.deepEqual(proximos.map((x) => x.id), ['a2', 'b1']);
  assert.equal(somarDias('2026-12-28', 7), '2027-01-04');
  assert.equal(somar(xs), 560.15);
});

test('dda: by supplier, by document, biggest total first, with overdue and the next due date', () => {
  const g = porFornecedor(linhas(retrato(), 'boletos', SEM_FILTROS_DDA), hoje);
  assert.deepEqual(g.map((x) => [x.documento, x.quantidade, x.total, x.vencido, x.proximo]), [
    ['12345678000199', 3, 260.05, 50, '2026-12-22'],
    ['11222333000144', 1, 300.1, 0, '2027-01-15'],
  ].sort((a, c) => (c[2] as number) - (a[2] as number)));
});

test('dda: ERP check — joined by id only when it was made on the same DDA file; pending groups; titles filtered', () => {
  const r = retrato();
  const vazio = { quantidade: 0, valor: 0 };
  const titulo = { codigo: '9', numero: '77', valor: 201, vencimento: '2026-12-22' };
  r.conferencia = {
    versao: 1, geradoEm: '2026-12-22T12:05:00-03:00', extrato: null,
    empresas: [
      {
        nome: 'Empresa A', dia: '2026-12-22', vencidosAntigos: vazio, debitosSemTitulo: vazio,
        boletos: [{ id: 'a1', situacao: 'certo', titulo }, { id: 'a2', situacao: 'valor_diferente', titulo }, { id: 'a3', situacao: 'sem_titulo', titulo: null }],
        titulos: [{ ...titulo, fornecedor: 'Concreto Ágil', situacao: 'nao_pago', banco: null, debitoEm: null }],
      },
      { nome: 'Empresa B', dia: '2026-12-21', vencidosAntigos: vazio, debitosSemTitulo: vazio, boletos: [{ id: 'b1', situacao: 'certo', titulo }], titulos: [] },
    ],
  };
  const p = pendenciasErp(linhas(r, 'boletos', SEM_FILTROS_DDA));
  assert.deepEqual(p.grupos.map((g) => [g.situacao, g.itens.map((x) => x.id)]), [['sem_titulo', ['a3']], ['valor_diferente', ['a2']]]);
  assert.deepEqual([p.certos, p.semConferencia], [1, 1], 'Empresa B: check made on the file of the day before');
  assert.equal(linhas(r, 'saiu', SEM_FILTROS_DDA)[0].erp, undefined);
  assert.equal(titulosErp(r.conferencia, { empresa: '', busca: 'agil' }).length, 1);
  assert.equal(titulosErp(r.conferencia, { empresa: 'Empresa B', busca: '' }).length, 0);
  assert.equal(pendenciasErp(linhas(retrato(), 'boletos', SEM_FILTROS_DDA)).semConferencia, 4, 'before the first check');
});

test('dda: per-company summary for the cards; late reception when the oldest file is too old', () => {
  const [a, bb] = resumoEmpresas(retrato(), hoje);
  assert.deepEqual([a.quantidade, a.total, a.vencidos, a.totalVencidos, a.semana, a.saiu, a.totalSaiu], [3, 550.1, 1, 50, 1, 1, 80]);
  assert.deepEqual([bb.quantidade, bb.semana, bb.saiu, bb.anterior], [1, 1, 0, null]);
  assert.equal(atrasado(retrato(), hoje), null);
  const velho = retrato();
  velho.empresas[1].dia = '2026-12-15';
  assert.equal(atrasado(velho, hoje), '2026-12-15');
});

test('dda: open titles of a cancelled invoice, soonest first; the matched bill is flagged even when it is right; a stale list warns', () => {
  const r = retrato();
  const zero = { quantidade: 0, valor: 0 };
  const cancelada = (codigo: string, vencimento: string) => ({ codigo, fornecedor: 'Fornecedor Sintético A', valor: 50, vencimento, nota: `9${codigo}`, emissao: '2026-12-01', fonte: 'sieg' as const });
  assert.deepEqual(titulosDeCancelada(r.conferencia), []);
  r.conferencia = {
    versao: 1, geradoEm: '2026-12-22T08:30:00-03:00', extrato: null, canceladasEm: '2026-12-22T06:12:00-03:00',
    empresas: [
      { nome: 'Empresa A', dia: r.empresas[0].dia, boletos: [
        { id: 'a1', situacao: 'certo', titulo: { codigo: '7', numero: '1', valor: 50, vencimento: '2026-12-20' } }, { id: 'a2', situacao: 'certo', titulo: { codigo: '8', numero: '2', valor: 200, vencimento: '2026-12-22' } },
      ], titulos: [], canceladas: [cancelada('5', '2027-06-15'), cancelada('7', '2026-12-29')], vencidosAntigos: zero, debitosSemTitulo: zero },
      { nome: 'Empresa B', dia: '2026-12-22', boletos: [], titulos: [], vencidosAntigos: zero, debitosSemTitulo: zero },
    ],
  };
  assert.deepEqual(titulosDeCancelada(r.conferencia).map((t) => [t.codigo, t.empresa]), [['7', 'Empresa A'], ['5', 'Empresa A']]);
  const xs = linhas(r, 'boletos', SEM_FILTROS_DDA);
  assert.deepEqual(xs.filter((x) => x.erp?.notaCancelada).map((x) => [x.id, x.erp?.notaCancelada]), [['a1', '97']]);
  const em = (canceladasEm: string | null | undefined) => canceladasParadas({ ...r.conferencia!, canceladasEm }, hoje);
  assert.deepEqual([em(undefined), em(null), em('2026-12-19T06:12:00-03:00'), em('2026-12-18T06:12:00-03:00')], [false, true, false, true]);
});

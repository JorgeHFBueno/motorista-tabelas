import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SEM_FILTROS, avisoDeCobertura, chaveMargem, custosPorCategoria, erroDoPeriodo, executivo, periodoPadrao, rankingDeObras, regrasEmTexto,
  rotulosDosFiltros, temFiltro, type Dashboard,
} from '../src/features/dashboard-financeiro/dashboardFinanceiroCore';

// Gestão › Dashboard financeiro (2026-12-03; The Manuscript, 23_DASHBOARD_FINANCEIRO.md): as regras de tela das abas Dashboard e Auditoria.

const m = (receita: number, custos: number) => ({ receita, custos, contribuicao: receita - custos, margemPercentual: receita ? (receita - custos) / receita : null });
const obra = (codObra: string, r: number, c: number) => ({ codObra, obra: `Obra ${codObra}`, competencia: m(r, c), caixa: m(0, 0) });
const d = {
  periodo: { inicio: '2026-01-01', fim: '2026-02-28' },
  resumo: { competencia: m(1000, 400), caixa: m(900, 500), divergencia: { receita: -100, custos: 100, contribuicao: -200 } },
  obras: [obra('1', 100, 50), obra('2', 0, 30), obra('3', 100, 150), obra('4', 0, 0)],
  mensal: [],
  empresas: [],
  classificacoes: {
    competencia: [{ classificacao: 'RECEITA_SERVICO', ...m(1000, 0), mensal: [{ anoMes: '2026-01', ...m(1000, 0) }] }, { classificacao: 'CUSTO_OBRA', ...m(0, 400), mensal: [{ anoMes: '2026-01', ...m(0, 400) }] }],
    caixa: [{ classificacao: 'CUSTO_OBRA', ...m(0, 500), mensal: [{ anoMes: '2026-01', ...m(0, 500) }], contas: [], contasTruncadas: false, quantidadeContas: 0 }],
  },
  tributos: { receitaBrutaServico: 0, qtdNotas: 0, totalTributos: 0, porTributo: [], porEmpresa: [] },
  reconciliacao: { totalMovimentado: 900, totalDashboard: 700, totalExcluido: 200, qtdLancamentos: 3, qtdLancamentosDashboard: 2, qtdLancamentosExcluidos: 1,
    porMotivo: [{ motivo: 'Obra', entraNoDashboard: true, valor: 700, qtdLancamentos: 2 }, { motivo: 'Transferência', entraNoDashboard: false, valor: 150, qtdLancamentos: 1 }, { motivo: 'Aplicação', entraNoDashboard: false, valor: 50, qtdLancamentos: 1 }] },
  filtros: { aplicados: { ...SEM_FILTROS, codObra: '3', crt: '1' }, opcoes: { empresas: [], obras: [{ codObra: '3', obra: 'Obra 3' }], classificacoes: [], regimesTributarios: [{ crt: '1', regimeTributario: 'Simples' }] }, cobertura: { codEmpresa: [], codObra: [], classificacao: [], crt: [] } },
  meta: { linhas: {}, linhasFiltradas: {}, obras: 4, empresas: 0 },
  comContas: false,
  auditoria: null,
} as unknown as Dashboard;

test('período padrão e limites (1 ano no painel, 1830 dias no histórico)', () => {
  assert.deepEqual(periodoPadrao('2026-12-03'), { inicio: '2026-07-01', fim: '2026-12-31' });
  assert.equal(erroDoPeriodo('2025-01-01', '2026-01-02'), 'O período vai até 1 ano.');
  assert.equal(erroDoPeriodo('2022-01-01', '2026-12-01', 1830), null);
  assert.equal(erroDoPeriodo('2020-01-01', '2026-12-01', 1830), 'O período vai até 1830 dias.');
});

test('visão executiva: obras no azul e no vermelho, drenagem e o maior motivo fora do resultado', () => {
  assert.deepEqual(executivo(d), { azul: 1, vermelho: 2, drenagem: -80, excluido: 200, maiorMotivo: 'Transferência' });
});

test('ranking: da pior para a melhor margem; sem receita, pelo sinal da contribuição', () => {
  assert.equal(chaveMargem(m(0, 30)), -Infinity);
  assert.deepEqual(rankingDeObras(d.obras).map((o) => o.codObra), ['2', '3', '1', '4']);
});

test('custos por categoria: só as com custo, por regime; plano de contas quando veio', () => {
  assert.deepEqual(custosPorCategoria(d, 'competencia').map((c) => [c.classificacao, c.custos]), [['CUSTO_OBRA', 400]]);
  assert.equal(custosPorCategoria(d, 'competencia')[0].contas, null);
  assert.deepEqual(custosPorCategoria(d, 'caixa')[0].contas, []);
  assert.deepEqual(custosPorCategoria(d, 'caixa')[0].mensal, [{ anoMes: '2026-01', valor: 500 }]);
});

test('filtros: rótulos pelas opções, aviso de cobertura de tributos e reconciliação', () => {
  assert.deepEqual(rotulosDosFiltros(d), { codEmpresa: 'Todos', codObra: 'Obra 3', classificacao: 'Todos', crt: 'Simples' });
  assert.equal(temFiltro(d.filtros.aplicados), true);
  assert.equal(temFiltro(SEM_FILTROS), false);
  assert.match(avisoDeCobertura(d.filtros.aplicados, 'tributos')!, /Obra e Classificação/);
  assert.match(avisoDeCobertura({ ...SEM_FILTROS, crt: '1' }, 'reconciliacao')!, /só por período e empresa/);
  assert.equal(avisoDeCobertura({ ...SEM_FILTROS, crt: '1' }, 'tributos'), null);
});

test('auditoria: regras do catálogo em frases', () => {
  assert.deepEqual(regrasEmTexto({ requiredFlags: { entra_no_resultado: 'SIM', escopo: 'OPERACIONAL' }, receita: 'RECEITA_*', ignoredClasses: ['A', 'B'] }),
    ['entra_no_resultado = SIM', 'escopo = OPERACIONAL', 'Receitas: RECEITA_*', 'Classes ignoradas: A, B']);
});

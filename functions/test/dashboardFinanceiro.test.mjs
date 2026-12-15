import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DashboardErro, lerFiltros, lerPedido, lerPedidoHistorico, montarDashboard, montarHistorico } from '../lib/dashboardFinanceiroDominio.js';
import { QUERIES, QUERY_HISTORICO_OBRA, createDashboardService } from '../lib/dashboardFinanceiro.js';
import { createResultadoService } from '../lib/resultadoObras.js';

// Dashboard financeiro (2026-12-03): as contas das abas Dashboard e Auditoria do /MKI do ledur-dashboard-financeiro, com a área
// dashboard. Dados sintéticos.

const comp = (extra = {}) => ({
  escopo: 'OPERACIONAL', entra_no_resultado: 'SIM', cod_empresa: 2, empresa: 'Ledur', ano: 2026, mes: 1, ano_mes: '2026-01',
  cod_obra: 10, obra: 'Obra A', cod_natureza: 10, natureza: 'Serviço', conta: '3.1.1.02.01', conta_descricao: 'Serviços prestados',
  classificacao: 'RECEITA_SERVICO', ordem_dre: 10, valor: 1000, valor_dre: 1000, qtd_notas: 1, ...extra,
});
const cx = (extra = {}) => ({
  origem: 'BANCO', escopo: 'OPERACIONAL', entra_no_resultado: 'SIM', cod_empresa: 2, empresa: 'Ledur', ano: 2026, mes: 1, ano_mes: '2026-01',
  cod_obra: 10, obra: 'Obra A', conta: '4.1', conta_descricao: 'Material', classificacao: 'CUSTO_OBRA', ordem_dre: 30, valor: -300, valor_dre: -300, qtd_lancamentos: 2, ...extra,
});
const imp = (extra = {}) => ({
  cod_empresa: 2, empresa: 'Ledur', crt: 3, regime_tributario: 'Normal', ano: 2026, mes: 1, ano_mes: '2026-01', cod_natureza: 10, natureza: 'Serviço',
  tributo: 'ISS', tipo_tributo: 'RETIDO', receita_bruta_servico: 1000, valor_tributo: 50, qtd_notas: 1, ...extra,
});
const rec = (extra = {}) => ({ cod_empresa: 2, empresa: 'Ledur', ano: 2026, mes: 1, ano_mes: '2026-01', entra_no_dashboard: 'SIM', motivo: 'Obra', valor: 500, qtd_lancamentos: 3, ...extra });
const PER = { dataInicio: '2026-01-01', dataFim: '2026-02-28' };
const SEM = { codEmpresa: null, codObra: null, classificacao: null, crt: null };

const dados = () => ({
  caixa: [cx(), cx({ classificacao: 'RECEITA_SERVICO', valor_dre: 900, ano_mes: '2026-02', conta: '3.1.1.02.01' }), cx({ cod_empresa: 3, empresa: 'Artebase', cod_obra: 11, obra: 'Obra B', valor_dre: -100 })],
  competencia: [comp(), comp({ classificacao: 'CUSTO_OBRA', conta: '4.1', conta_descricao: 'Material', valor_dre: -400 }), comp({ cod_obra: 11, obra: 'Obra B', cod_empresa: 3, empresa: 'Artebase', classificacao: 'CUSTO_OBRA', valor_dre: -50 }), comp({ escopo: 'INTERCOMPANY', valor_dre: 9999 })],
  impostos: [imp(), imp({ tipo_tributo: 'PROPRIO', tributo: 'PIS', valor_tributo: 10 }), imp({ cod_empresa: 3, empresa: 'Artebase', crt: 1, regime_tributario: 'Simples' })],
  reconciliacao: [rec(), rec({ entra_no_dashboard: 'NAO', motivo: 'Transferência', valor: 200, qtd_lancamentos: 1 })],
});

test('pedido e filtros: período de até 1 ano; empresa, obra e regime por código; classificação por texto', () => {
  assert.deepEqual(lerPedido({ ...PER }).filtros, SEM);
  assert.deepEqual(lerPedido({ dataInicio: '2026-07-01', dataFim: '2026-12-31' }).parametros, { DataInicio: '20260701', DataFim: '20261231' }, '3, 29, 30 e 31 recebem AAAAMMDD');
  assert.equal(lerPedido({ ...PER, filtros: { codObra: '10', classificacao: 'CUSTO_OBRA', crt: 3 } }).filtros.crt, '3');
  assert.equal(lerPedido({ dataInicio: '2025-01-01', dataFim: '2026-01-02' }), null);
  assert.equal(lerFiltros({ codObra: '1 OR 1=1' }), null);
  assert.equal(lerFiltros({ outro: 1 }), null);
  assert.deepEqual(lerPedidoHistorico({ codObra: '10', dataInicio: '2022-01-01', dataFim: '2026-12-01' }).parametros, { CodObra: '10', DataInicio: '20220101', DataFim: '20261201' }, 'a 74 recebe AAAAMMDD');
  assert.equal(lerPedidoHistorico({ codObra: '10', dataInicio: '2020-01-01', dataFim: '2026-12-01' }), null, 'até 1830 dias');
});

test('dashboard: os dois regimes, a divergência, obras, empresas, série mensal, tributos e reconciliação', () => {
  const r = montarDashboard({ ...dados(), ...PER, filtros: SEM });
  assert.deepEqual(r.resumo.competencia, { receita: 1000, custos: 450, contribuicao: 550, margemPercentual: 0.55 });
  assert.deepEqual(r.resumo.caixa, { receita: 900, custos: 400, contribuicao: 500, margemPercentual: 0.5556 });
  assert.deepEqual(r.resumo.divergencia, { receita: -100, custos: -50, contribuicao: -50 });
  assert.deepEqual(r.obras.map((o) => [o.codObra, o.competencia.contribuicao]), [['10', 600], ['11', -50]]);
  assert.deepEqual(r.empresas.map((e) => e.codEmpresa), ['2', '3']);
  assert.deepEqual(r.mensal.map((m) => [m.anoMes, m.caixa.contribuicao]), [['2026-01', -400], ['2026-02', 900]]);
  assert.deepEqual(r.classificacoes.caixa.map((c) => c.classificacao).sort(), ['CUSTO_OBRA', 'RECEITA_SERVICO']);
  assert.equal(r.tributos.totalTributos, 110);
  assert.deepEqual(r.tributos.porTributo.find((t) => t.tributo === 'ISS'), { tributo: 'ISS', retido: 100, proprio: 0, total: 100 });
  assert.equal(r.reconciliacao.totalExcluido, 200);
  assert.equal(r.reconciliacao.porMotivo[0].entraNoDashboard, true);
  assert.equal(r.classificacoes.competencia[0].contas, undefined, 'sem editar, sem plano de contas');
});

test('filtros: obra e classificação recortam caixa e competência; regime só os tributos; as opções ignoram o próprio filtro', () => {
  const r = montarDashboard({ ...dados(), ...PER, filtros: { ...SEM, codObra: '11' } });
  assert.deepEqual(r.obras.map((o) => o.codObra), ['11']);
  assert.equal(r.tributos.totalTributos, 110, 'obra não recorta tributos');
  assert.deepEqual(r.filtros.opcoes.obras.map((o) => o.codObra), ['10', '11']);
  const crt = montarDashboard({ ...dados(), ...PER, filtros: { ...SEM, crt: '1' } });
  assert.equal(crt.tributos.totalTributos, 50);
  assert.equal(crt.resumo.competencia.receita, 1000);
  assert.deepEqual(crt.filtros.opcoes.regimesTributarios.map((x) => x.crt), ['3', '1']);
  const emp = montarDashboard({ ...dados(), ...PER, filtros: { ...SEM, codEmpresa: '3' } });
  assert.equal(emp.reconciliacao.totalMovimentado, 0);
  assert.equal(emp.filtros.opcoes.empresas.length, 2);
  assert.deepEqual(r.filtros.cobertura.crt, ['impostos']);
});

test('plano de contas (editar) nos dois regimes; contrato do ERP conferido', () => {
  const r = montarDashboard({ ...dados(), ...PER, filtros: SEM, comContas: true });
  assert.equal(r.classificacoes.caixa.find((c) => c.classificacao === 'CUSTO_OBRA').contas[0].valor, 400);
  assert.equal(r.classificacoes.competencia.find((c) => c.classificacao === 'RECEITA_SERVICO').contas[0].conta, '3.1.1.02.01');
  assert.throws(() => montarDashboard({ ...dados(), impostos: [{ tributo: 'ISS' }], ...PER, filtros: SEM }), DashboardErro);
  assert.throws(() => montarDashboard({ ...dados(), caixa: [cx({ valor_dre: 'x' })], ...PER, filtros: SEM }), DashboardErro);
  assert.throws(() => montarDashboard({ ...dados(), reconciliacao: null, ...PER, filtros: SEM }), DashboardErro);
});

test('histórico da obra: competência da obra (as linhas de outra obra não contam), com a série mensal', () => {
  const h = montarHistorico({ competencia: dados().competencia, codObra: '10', ...PER });
  assert.equal(h.obra, 'Obra A');
  assert.deepEqual(h.resumo, { receita: 1000, custos: 400, contribuicao: 600, margemPercentual: 0.6 });
  assert.deepEqual(h.mensal.map((m) => m.contribuicao), [600, 0]);
  assert.equal(h.linhas, 3);
  assert.equal(montarHistorico({ competencia: dados().competencia, codObra: '99', ...PER }).linhas, 0);
});

test('SQL versionado: os seis arquivos estão em functions/sql', async () => {
  for (const f of ['01_caixa_por_obra', '02_competencia_por_obra', '03_impostos_notas_servico', '04_reconciliacao_caixa', '05_notas_receita_por_obra', '06_competencia_historico_obra']) {
    assert.match(await readFile(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'), /SELECT/i);
  }
});

test('acesso: o Dashboard para quem vê a área dashboard; contas, auditoria, SQL e notas só para quem edita', async () => {
  const pessoas = {
    ver: { ativo: true, perfis: {}, areas: { dashboard: 'ver' } },
    editar: { ativo: true, perfis: {}, areas: { dashboard: 'editar' } },
    outro: { ativo: true, perfis: {}, areas: { resultado: 'ver', faturamento: 'editar' } },
  };
  const d = dados();
  const chamadas = [];
  const registros = [];
  let t = 1_000;
  const s = createDashboardService({
    async funcionario(uid) { return pessoas[uid]; },
    async consultar(id) { chamadas.push(id); return id === 3 ? d.caixa : id === 29 || id === QUERY_HISTORICO_OBRA ? d.competencia : id === 30 ? d.impostos : d.reconciliacao; },
    async lerSql(arquivo) { return `-- ${arquivo}\nSELECT 1`; },
    agora: () => (t += 5),
    registrar(e, x) { registros.push({ e, x }); },
  });
  await assert.rejects(s.painel(undefined, PER), { code: 'unauthenticated' });
  await assert.rejects(s.painel('outro', PER), { code: 'permission-denied' });
  assert.equal(chamadas.length, 0);
  const ver = await s.painel('ver', PER);
  assert.equal(ver.auditoria, null);
  assert.deepEqual([...chamadas].sort((a, b) => a - b), Object.values(QUERIES).sort((a, b) => a - b));
  const ed = await s.painel('editar', PER);
  assert.deepEqual(ed.auditoria.queries.map((q) => [q.alias, q.queryCode, q.rowCount]), [['caixa', 3, 3], ['competencia', 29, 4], ['impostos', 30, 3], ['reconciliacao', 31, 2]]);
  assert.ok(ed.auditoria.queries[0].fields.includes('valor_dre'));
  assert.ok(ed.auditoria.indicatorOrigins.length > 5);
  await assert.rejects(s.sql('ver', { alias: 'caixa' }), { code: 'permission-denied' });
  assert.match((await s.sql('editar', { alias: 'historicoObra' })).sql, /06_competencia_historico_obra/);
  await assert.rejects(s.sql('editar', { alias: '../segredo' }), { code: 'invalid-argument' });
  assert.equal((await s.historico('ver', { codObra: '10', ...PER })).classificacoes[0].contas, undefined);
  assert.equal(chamadas.at(-1), 74, 'o histórico usa a query 74 (06_competencia_historico_obra)');
  assert.doesNotMatch(JSON.stringify(registros), /Obra A|Serviços prestados|1000/, 'o log não guarda valores nem nomes');

  const notas = createResultadoService({
    async funcionario(uid) { return pessoas[uid]; },
    async consultar() { return [{ numero: '1', data: '2026-01-05', valor: 10 }]; },
    registrar() {},
  });
  const N = { codObra: '10', conta: '3.1.1.02.01', dataInicio: '2026-01-01', dataFim: '2026-01-31' };
  assert.equal((await notas.notas('editar', N)).quantidade, 1, 'Origem da receita: dashboard editar lê as notas');
  await assert.rejects(notas.notas('ver', N), { code: 'permission-denied' });
  await assert.rejects(notas.painel('editar', PER), { code: 'permission-denied' }, 'o painel do Resultado continua só da área resultado');
});

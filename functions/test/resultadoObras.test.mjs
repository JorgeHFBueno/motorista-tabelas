import assert from 'node:assert/strict';
import test from 'node:test';
import { ResultadoErro, lerPedido, lerPedidoNotas, montarResultado, notasDaObra } from '../lib/resultadoObrasDominio.js';
import { QUERY_CAIXA, QUERY_COMPETENCIA, QUERY_NOTAS, createResultadoService } from '../lib/resultadoObras.js';

// Resultado por obra (2026-12-03): as contas do Painel de Obras do ledur-dashboard-financeiro, com a área resultado. Sintético.

const comp = (extra = {}) => ({
  escopo: 'OPERACIONAL', entra_no_resultado: 'SIM', cod_empresa: 2, empresa: 'Ledur', ano: 2026, mes: 1, ano_mes: '2026-01',
  cod_obra: 10, obra: 'Obra A', cod_natureza: 1, natureza: 'Venda', conta: '3.1.1.01.01', conta_descricao: 'Receita de serviços',
  classificacao: 'RECEITA_SERVICO', ordem_dre: 1, valor: 1000, valor_dre: 1000, qtd_notas: 1, ...extra,
});
const cx = (extra = {}) => ({
  origem: 'BANCO', escopo: 'OPERACIONAL', entra_no_resultado: 'SIM', cod_empresa: 2, empresa: 'Ledur', ano: 2026, mes: 1, ano_mes: '2026-01',
  cod_obra: 10, obra: 'Obra A', conta: '4.1.1', conta_descricao: 'Material', classificacao: 'CUSTO_MATERIAL', ordem_dre: 2,
  valor: -300, valor_dre: -300, qtd_lancamentos: 1, ...extra,
});
const PER = { dataInicio: '2026-01-01', dataFim: '2026-03-31' };

const competencia = [
  comp(),
  comp({ classificacao: 'CUSTO_MATERIAL', conta: '4.1.1', conta_descricao: 'Material', valor_dre: -400 }),
  comp({ ano_mes: '2026-02', valor_dre: '500.50' }),
  comp({ cod_obra: 11, obra: 'Obra B', cod_empresa: 3, empresa: 'Artebase', classificacao: 'CUSTO_MATERIAL', conta: '4.1.1', conta_descricao: 'Material', valor_dre: -200 }),
  comp({ escopo: 'ADMINISTRATIVO', valor_dre: 99999 }),
  comp({ entra_no_resultado: 'NAO', valor_dre: 99999 }),
];
const caixa = [cx(), cx({ classificacao: 'RECEITA_SERVICO', valor_dre: 800, ano_mes: '2026-02' })];

test('pedido: período de até 1 ano e recorte de empresa e obra por código', () => {
  assert.deepEqual(lerPedido({ ...PER, codEmpresa: '2', codObra: null }).parametros, { DataInicio: '20260101', DataFim: '20260331' }, 'o ERP recebe AAAAMMDD');
  assert.deepEqual(lerPedidoNotas({ codObra: '10', conta: '3.1.1.01.01', dataInicio: '2026-01-01', dataFim: '2026-01-31' }).parametros,
    { CodObra: '10', Conta: '3.1.1.01.01', DataInicio: '20260101', DataFim: '20260131' });
  assert.equal(lerPedido({ ...PER, codEmpresa: '2' }).codObra, null);
  assert.equal(lerPedido({ dataInicio: '2025-01-01', dataFim: '2026-01-02' }), null);
  assert.equal(lerPedido({ ...PER, codObra: '1 OR 1=1' }), null);
  assert.equal(lerPedido({ ...PER, outra: 1 }), null);
  assert.equal(lerPedidoNotas({ codObra: '10', conta: '3.1.1.01.01', dataInicio: '2026-01-01', dataFim: '2026-01-31' }).parametros.Conta, '3.1.1.01.01');
  assert.equal(lerPedidoNotas({ codObra: '10', conta: '4.1.1', dataInicio: '2026-01-01', dataFim: '2026-01-31' }), null, 'só conta de receita');
  assert.equal(lerPedidoNotas({ codObra: '10', conta: '3.1.1.01', dataInicio: '2026-01-01', dataFim: '2026-02-01' }), null, 'até 31 dias');
});

test('painel: só linhas operacionais que entram no resultado; receita, custo, contribuição e margem por obra', () => {
  const r = montarResultado({ caixa, competencia, ...PER });
  assert.deepEqual(r.resumo.competencia, { receita: 1500.5, custos: 600, contribuicao: 900.5, margemPercentual: 0.6001 });
  assert.deepEqual(r.resumo.caixa, { receita: 800, custos: 300, contribuicao: 500, margemPercentual: 0.625 });
  assert.deepEqual(r.obras.map((o) => [o.codObra, o.competencia.contribuicao, o.caixa.contribuicao]), [['10', 1100.5, 500], ['11', -200, 0]]);
  assert.equal(r.obras[1].competencia.margemPercentual, null, 'sem receita, sem margem');
  assert.deepEqual(r.mensal.map((m) => m.anoMes), ['2026-01', '2026-02', '2026-03']);
  assert.equal(r.mensal[1].caixa.contribuicao, 800);
  assert.deepEqual(r.classificacoes.map((c) => c.classificacao), ['RECEITA_SERVICO', 'CUSTO_MATERIAL']);
  assert.equal(r.classificacoes[0].contas, undefined, 'sem editar, sem plano de contas');
  assert.deepEqual(r.empresas, [{ codEmpresa: '3', empresa: 'Artebase' }, { codEmpresa: '2', empresa: 'Ledur' }]);
});

test('recorte: obra e empresa filtram as linhas; as empresas do filtro ignoram o recorte de empresa', () => {
  const obra = montarResultado({ caixa, competencia, ...PER, codObra: '11' });
  assert.deepEqual(obra.obras.map((o) => o.codObra), ['11']);
  assert.equal(obra.resumo.competencia.custos, 200);
  const empresa = montarResultado({ caixa, competencia, ...PER, codEmpresa: '2' });
  assert.deepEqual(empresa.obras.map((o) => o.codObra), ['10']);
  assert.equal(empresa.empresas.length, 2);
});

test('plano de contas (editar): contas com o valor do lado da classificação e a série mensal', () => {
  const r = montarResultado({ caixa, competencia, ...PER, comContas: true });
  const receita = r.classificacoes.find((c) => c.classificacao === 'RECEITA_SERVICO');
  assert.deepEqual(receita.contas.map((c) => [c.conta, c.valor]), [['3.1.1.01.01', 1500.5]]);
  assert.deepEqual(receita.contas[0].mensal.map((m) => m.valor), [1000, 500.5, 0]);
  const custo = r.classificacoes.find((c) => c.classificacao === 'CUSTO_MATERIAL');
  assert.equal(custo.contas[0].valor, 600);
  assert.equal(receita.contasTruncadas, false);
});

test('linhas fora do contrato do ERP são recusadas', () => {
  assert.throws(() => montarResultado({ caixa, competencia: [comp({ valor_dre: 'abc' })], ...PER }), ResultadoErro);
  const semCampo = comp(); delete semCampo.classificacao;
  assert.throws(() => montarResultado({ caixa, competencia: [semCampo], ...PER }), ResultadoErro);
  assert.throws(() => montarResultado({ caixa: [null], competencia, ...PER }), ResultadoErro);
});

test('notas: número, data e valor, até 200, com o corte', () => {
  const r = notasDaObra(Array.from({ length: 201 }, (_, i) => ({ numero: 100 + i, data: '2026-01-10', valor: '10.555' })));
  assert.equal(r.quantidade, 200);
  assert.equal(r.truncado, true);
  assert.deepEqual(r.notas[0], { numero: '100', data: '2026-01-10', valor: 10.56 });
  assert.throws(() => notasDaObra([{ numero: '', data: '2026-01-10', valor: 1 }]), ResultadoErro);
  assert.throws(() => notasDaObra([{ numero: '1', data: '10/01/2026', valor: 1 }]), ResultadoErro);
});

test('acesso: o painel para quem vê a área resultado; contas e notas só para quem edita (ou adm2)', async () => {
  const pessoas = {
    ver: { ativo: true, perfis: {}, areas: { resultado: 'ver' } },
    editar: { ativo: true, perfis: {}, areas: { resultado: 'editar' } },
    adm2: { ativo: true, perfis: { adm2: true } },
    faturamento: { ativo: true, perfis: {}, areas: { faturamento: 'editar', gestao: 'editar' } },
  };
  const chamadas = [];
  const registros = [];
  const s = createResultadoService({
    async funcionario(uid) { return pessoas[uid]; },
    async consultar(id, p) { chamadas.push({ id, p }); return id === QUERY_CAIXA ? caixa : id === QUERY_COMPETENCIA ? competencia : [{ numero: '1', data: '2026-01-05', valor: 10 }]; },
    registrar(e, d) { registros.push({ e, d }); },
  });
  await assert.rejects(s.painel(undefined, PER), { code: 'unauthenticated' });
  await assert.rejects(s.painel('faturamento', PER), { code: 'permission-denied' });
  assert.equal(chamadas.length, 0);
  assert.equal((await s.painel('ver', PER)).classificacoes[0].contas, undefined);
  assert.ok((await s.painel('editar', PER)).classificacoes[0].contas);
  assert.ok((await s.painel('adm2', PER)).comContas);
  assert.deepEqual(chamadas.slice(0, 2).map((c) => c.id).sort((a, b) => a - b), [QUERY_CAIXA, QUERY_COMPETENCIA]);
  const NOTAS = { codObra: '10', conta: '3.1.1.01.01', dataInicio: '2026-01-01', dataFim: '2026-01-31' };
  await assert.rejects(s.notas('ver', NOTAS), { code: 'permission-denied' });
  assert.equal((await s.notas('editar', NOTAS)).quantidade, 1);
  assert.equal(chamadas.at(-1).id, QUERY_NOTAS);
  await assert.rejects(s.painel('ver', { dataInicio: '2026-02-01', dataFim: '2026-01-01' }), { code: 'invalid-argument' });
  assert.doesNotMatch(JSON.stringify(registros), /1500|Receita de serviços|Obra A/, 'o log não guarda valores nem nomes');
});

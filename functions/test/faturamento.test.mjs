import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FATURAMENTO_TOP_CLIENTES, FaturamentoErro, agregarFaturamento, lerPedidoFaturamento, lerPedidoNotas, notasDoFaturamento,
} from '../lib/faturamentoDominio.js';
import { QUERY_FATURAMENTO, QUERY_FATURAMENTO_NOTAS, createFaturamentoService } from '../lib/faturamento.js';

// Faturamento da Gestão (2026-12-03): mesmas regras do /MKI do ledur-dashboard-financeiro, com a área faturamento no lugar
// de viewer/admin. Dados sintéticos: nenhum valor real.

const linha = (extra = {}) => ({
  cod_empresa: 1, empresa: 'Empresa Sintetica A', ano_mes: '2026-01', grupo: 'RECEITA', categoria: 'SERVICO_PRIVADO',
  cod_cliente: 501, cliente: 'Cliente Sintetico 1', valor: '1000.00', qtd_documentos: 2, ...extra,
});
const PERIODO = { dataInicio: '2026-01-01', dataFim: '2026-06-30' };

test('pedido dos totais: datas válidas, início antes do fim, até 1 ano e só as duas chaves', () => {
  assert.deepEqual(lerPedidoFaturamento({ dataInicio: '2026-01-01', dataFim: '2026-12-31' }).parametros, { DataInicio: '20260101', DataFim: '20261231' }, 'o ERP recebe AAAAMMDD');
  assert.equal(lerPedidoFaturamento({ dataInicio: '2025-01-01', dataFim: '2026-01-02' }), null);
  assert.equal(lerPedidoFaturamento({ dataInicio: '2026-02-01', dataFim: '2026-01-01' }), null);
  assert.equal(lerPedidoFaturamento({ dataInicio: '2026-01-01', dataFim: '2026-02-30' }), null);
  assert.equal(lerPedidoFaturamento({ dataInicio: '2026-01-01', dataFim: '2026-01-31', extra: 1 }), null);
  assert.equal(lerPedidoFaturamento(null), null);
});

test('pedido das notas: empresa opcional (0 = todas) e até 31 dias', () => {
  assert.deepEqual(lerPedidoNotas({ codEmpresa: null, dataInicio: '2026-05-01', dataFim: '2026-05-31' }).parametros, { CodEmpresa: '0', DataInicio: '20260501', DataFim: '20260531' });
  assert.equal(lerPedidoNotas({ codEmpresa: '2', dataInicio: '2026-05-01', dataFim: '2026-05-31' }).parametros.CodEmpresa, '2');
  assert.equal(lerPedidoNotas({ codEmpresa: null, dataInicio: '2026-05-01', dataFim: '2026-06-01' }), null);
  assert.equal(lerPedidoNotas({ codEmpresa: '0', dataInicio: '2026-05-01', dataFim: '2026-05-02' }), null);
  assert.equal(lerPedidoNotas({ codEmpresa: '1 OR 1=1', dataInicio: '2026-05-01', dataFim: '2026-05-02' }), null);
  assert.equal(lerPedidoNotas({ dataInicio: '2026-05-01', dataFim: '2026-05-02' }), null);
});

test('soma a receita bruta por mês, trimestre, tipo e empresa', () => {
  const r = agregarFaturamento({
    ...PERIODO,
    linhas: [
      linha(),
      linha({ ano_mes: '2026-02', categoria: 'SERVICO_MUNICIPIO', cod_cliente: 502, cliente: 'Municipio Sintetico', valor: 500 }),
      linha({ ano_mes: '2026-04', categoria: 'VENDA_PRODUTO', cod_empresa: 2, empresa: 'Empresa Sintetica B', valor: 300 }),
      linha({ ano_mes: '2026-04', categoria: 'ALUGUEL', cod_cliente: null, cliente: null, valor: 200, qtd_documentos: 1 }),
    ],
  });
  assert.equal(r.resumo.receitaBruta, 2000);
  assert.equal(r.resumo.qtdDocumentos, 7);
  assert.deepEqual(r.mensal.map((m) => m.total), [1000, 500, 0, 500, 0, 0]);
  assert.equal(r.mensal[3].porCategoria.ALUGUEL, 200);
  assert.deepEqual(r.trimestral, [{ trimestre: '2026-T1', total: 1500 }, { trimestre: '2026-T2', total: 500 }]);
  assert.deepEqual(r.porCategoria.map((c) => [c.categoria, c.valor, c.participacao]), [
    ['SERVICO_PRIVADO', 1000, 0.5], ['SERVICO_MUNICIPIO', 500, 0.25], ['VENDA_PRODUTO', 300, 0.15], ['ALUGUEL', 200, 0.1],
  ]);
  assert.deepEqual(r.porEmpresa.map((e) => [e.codEmpresa, e.receitaBruta]), [['1', 1700], ['2', 300]]);
});

test('venda entre empresas fica à parte e o que ficou fora só pelo total de cada motivo', () => {
  const r = agregarFaturamento({
    ...PERIODO,
    linhas: [
      linha(),
      linha({ grupo: 'INTERCOMPANY', categoria: 'VENDA_PRODUTO', valor: 5000, cod_cliente: 900, cliente: 'Empresa do grupo' }),
      linha({ grupo: 'FORA', categoria: 'REMESSA_CANTEIRO', valor: 700, cod_cliente: null, cliente: null }),
      linha({ grupo: 'FORA', categoria: 'NOTA_CANCELADA', valor: 10, cod_cliente: null, cliente: null, qtd_documentos: 1 }),
    ],
  });
  assert.equal(r.resumo.receitaBruta, 1000);
  assert.equal(r.resumo.intercompany, 5000);
  assert.deepEqual(r.intercompany.porEmpresa, [{ codEmpresa: '1', empresa: 'Empresa Sintetica A', valor: 5000 }]);
  assert.equal(r.resumo.fora, 710);
  assert.deepEqual(r.fora.find((f) => f.categoria === 'NOTA_CANCELADA'), { categoria: 'NOTA_CANCELADA', valor: 10, qtdDocumentos: 1 });
  assert.equal(r.fora.length, 6);
});

test('sem a área editar não sai nenhum dado de cliente; com ela, os 20 maiores e o restante somado', () => {
  const sem = agregarFaturamento({ ...PERIODO, linhas: [linha()] });
  assert.equal(sem.clientes, null);
  assert.doesNotMatch(JSON.stringify(sem), /Cliente Sintetico|501/);

  const linhas = Array.from({ length: FATURAMENTO_TOP_CLIENTES + 5 }, (_, i) => linha({ cod_cliente: 1000 + i, cliente: `Cliente ${i}`, valor: 100 + i }));
  linhas.push(linha({ categoria: 'ALUGUEL', cod_cliente: null, cliente: null, valor: 50 }));
  const com = agregarFaturamento({ ...PERIODO, linhas, comClientes: true });
  assert.equal(com.clientes.quantidade, FATURAMENTO_TOP_CLIENTES + 6);
  assert.equal(com.clientes.itens.length, FATURAMENTO_TOP_CLIENTES);
  assert.equal(com.clientes.itens[0].cliente, `Cliente ${FATURAMENTO_TOP_CLIENTES + 4}`);
  assert.equal(com.clientes.demais.quantidade, 6);
  const soma = com.clientes.itens.reduce((s, c) => s + c.valor, 0) + com.clientes.demais.valor;
  assert.equal(Math.round(soma * 100) / 100, com.resumo.receitaBruta);
});

test('linhas fora do contrato do ERP são recusadas', () => {
  const ruins = [
    linha({ grupo: 'OUTRO' }), linha({ categoria: 'REMESSA_CANTEIRO' }), linha({ grupo: 'FORA', categoria: 'SERVICO_PRIVADO' }),
    linha({ valor: 'abc' }), linha({ ano_mes: '2026-1' }), (() => { const l = linha(); delete l.cliente; return l; })(), null,
  ];
  for (const l of ruins) assert.throws(() => agregarFaturamento({ ...PERIODO, linhas: [l] }), FaturamentoErro);
});

test('notas: conferidas, até 200 e marcando o corte', () => {
  const nota = (i) => ({ numero: 100 + i, data: '2026-05-10', cod_empresa: 1, cliente: 'Cliente Sintetico', valor: '123.456', situacao: 'autorizada', categoria: 'SERVICO_PRIVADO', extra: 'não sai' });
  const r = notasDoFaturamento(Array.from({ length: 201 }, (_, i) => nota(i)));
  assert.equal(r.quantidade, 200);
  assert.equal(r.truncado, true);
  assert.deepEqual(r.notas[0], { numero: '100', data: '2026-05-10', codEmpresa: '1', cliente: 'Cliente Sintetico', valor: 123.46, situacao: 'AUTORIZADA', categoria: 'SERVICO_PRIVADO' });
  assert.equal(notasDoFaturamento([{ ...nota(0), cliente: null }]).notas[0].cliente, '(sem cliente identificado)');
  const base = { numero: '1', data: '2026-05-10', cod_empresa: 1, cliente: 'C', valor: 1, situacao: 'AUTORIZADA', categoria: 'VENDA_PRODUTO' };
  for (const ruim of [{ ...base, data: '10/05/2026' }, { ...base, situacao: 'PENDENTE' }, { ...base, categoria: 'QUALQUER' }, { ...base, numero: '' }, { ...base, valor: '1,00' }, { ...base, cliente: 'x'.repeat(121) }]) {
    assert.throws(() => notasDoFaturamento([ruim]), FaturamentoErro);
  }
});

function servico(funcionarios) {
  const chamadas = [];
  const registros = [];
  const s = createFaturamentoService({
    async funcionario(uid) { return funcionarios[uid]; },
    async consultar(queryId, parametros) {
      chamadas.push({ queryId, parametros });
      return queryId === QUERY_FATURAMENTO ? [linha()] : [{ numero: '1', data: '2026-05-10', cod_empresa: 1, cliente: 'C', valor: 1, situacao: 'AUTORIZADA', categoria: 'VENDA_PRODUTO' }];
    },
    registrar(evento, dados) { registros.push({ evento, dados }); },
  });
  return { s, chamadas, registros };
}
const PESSOAS = {
  ver: { ativo: true, perfis: {}, areas: { faturamento: 'ver' } },
  editar: { ativo: true, perfis: {}, areas: { faturamento: 'editar' } },
  adm2: { ativo: true, perfis: { adm2: true } },
  gestao: { ativo: true, perfis: {}, areas: { gestao: 'editar' } },
  inativo: { ativo: false, perfis: {}, areas: { faturamento: 'editar' } },
};
const NOTAS = { codEmpresa: null, dataInicio: '2026-05-01', dataFim: '2026-05-31' };

test('totais: só quem vê a área faturamento; clientes só para quem edita (ou adm2)', async () => {
  const { s, chamadas, registros } = servico(PESSOAS);
  await assert.rejects(s.resumo(undefined, PERIODO), { code: 'unauthenticated' });
  for (const uid of ['gestao', 'inativo', 'ninguem']) await assert.rejects(s.resumo(uid, PERIODO), { code: 'permission-denied' });
  assert.equal(chamadas.length, 0, 'sem acesso, o ERP não é consultado');
  assert.equal((await s.resumo('ver', PERIODO)).clientes, null);
  assert.equal((await s.resumo('editar', PERIODO)).clientes.itens.length, 1);
  assert.equal((await s.resumo('adm2', PERIODO)).clientes.itens.length, 1);
  assert.deepEqual(chamadas[0], { queryId: 72, parametros: { DataInicio: '20260101', DataFim: '20260630' } });
  await assert.rejects(s.resumo('ver', { dataInicio: '2024-01-01', dataFim: '2026-01-01' }), { code: 'invalid-argument' });
  assert.doesNotMatch(JSON.stringify(registros), /Cliente Sintetico|1000/, 'o log não guarda cliente nem valor');
});

test('notas: só quem edita a área faturamento (ou adm2), na query 73', async () => {
  const { s, chamadas } = servico(PESSOAS);
  await assert.rejects(s.notas('ver', NOTAS), { code: 'permission-denied' });
  await assert.rejects(s.notas('gestao', NOTAS), { code: 'permission-denied' });
  const r = await s.notas('editar', NOTAS);
  assert.equal(r.quantidade, 1);
  assert.equal((await s.notas('adm2', NOTAS)).truncado, false);
  assert.deepEqual(chamadas[0], { queryId: QUERY_FATURAMENTO_NOTAS, parametros: { CodEmpresa: '0', DataInicio: '20260501', DataFim: '20260531' } });
  await assert.rejects(s.notas('editar', { ...NOTAS, dataFim: '2026-06-15' }), { code: 'invalid-argument' });
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplicarOrcamento, conferirOrcamento, createErpOrcamentoService, somarRealizado } from '../lib/erpOrcamento.js';

const funcionarios = { adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } };
const catalogos = {
  empresas: new Set(['1', '2']), centros: new Set(['4']),
  planos: new Map([
    ['116', { codigo: '116', descricao: 'COMPRAS', analitica: '1' }], ['94', { codigo: '94', descricao: 'VENDAS', analitica: '1' }],
    ['10', { codigo: '10', descricao: 'DESPESAS', analitica: '' }], ['26', { codigo: '26', descricao: 'CONSORCIOS', analitica: '1', foraOrcamento: '1' }],
  ]),
};

function montar(itens = [], movimentos = []) {
  const estado = { itens, historico: [], realizado: null, de: null };
  const service = createErpOrcamentoService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async catalogos() { return catalogos; },
    async atualizarOrcamento(ano, uid, mudar, historico) { estado.ano = ano; estado.itens = mudar(estado.itens); estado.historico.push(historico); },
    async lerMovimentos(de, ate) { estado.de = [de, ate]; return movimentos; },
    async gravarRealizado(ano, valores, n) { estado.realizado = { ano, valores, n }; },
  });
  return { estado, service };
}

test('erpOrcamentoGravar / erpOrcamentoRealizado: only an active adm2', async () => {
  const { service, estado } = montar();
  const p = { ano: 2026, empresa: '', centro: '', valores: [{ plano: '116', mes: 1, valor: 10 }] };
  await assert.rejects(service.gravar(undefined, p), (e) => e.code === 'unauthenticated');
  await assert.rejects(service.gravar('erp', p), (e) => e.code === 'permission-denied');
  await assert.rejects(service.realizado('erp', { ano: 2026 }), (e) => e.code === 'permission-denied');
  assert.equal(estado.historico.length, 0);
  assert.equal(estado.realizado, null);
});

test('conferirOrcamento: year, company, centre, analytic accounts in the budget, months, values and no repeats', () => {
  const ok = { ano: 2026, empresa: '1', centro: '4', valores: [{ plano: '116', mes: 3, valor: 1500.456 }] };
  assert.deepEqual(conferirOrcamento(ok, catalogos), { ano: 2026, empresa: '1', centro: '4', valores: [{ plano: '116', mes: 3, valor: 1500.46 }] });
  const erro = (x) => conferirOrcamento({ ...ok, ...x }, catalogos);
  assert.match(erro({ ano: 1999 }), /Ano/);
  assert.match(erro({ ano: '2026' }), /Ano/);
  assert.match(erro({ empresa: '9' }), /empresa 9/);
  assert.match(erro({ centro: '9' }), /centro de custo 9/);
  assert.match(erro({ valores: [] }), /Nenhum valor/);
  assert.match(erro({ valores: [{ plano: '999', mes: 1, valor: 1 }] }), /plano de contas 999/);
  assert.match(erro({ valores: [{ plano: '10', mes: 1, valor: 1 }] }), /sintética/);
  assert.match(erro({ valores: [{ plano: '26', mes: 1, valor: 1 }] }), /não entrar no orçamento/);
  assert.match(erro({ valores: [{ plano: '116', mes: 13, valor: 1 }] }), /Mês/);
  assert.match(erro({ valores: [{ plano: '116', mes: 1, valor: -1 }] }), /Valor inválido/);
  assert.match(erro({ valores: [{ plano: '116', mes: 1, valor: 1 }, { plano: '116', mes: 1, valor: 2 }] }), /duas vezes/);
  assert.deepEqual(conferirOrcamento({ ...ok, empresa: '', centro: '' }, catalogos).empresa, '', 'whole group, no centre');
});

test('aplicarOrcamento: replaces the same month/company/plan/centre, zero deletes, other companies and centres stay', () => {
  const base = [
    { mes: 1, empresa: '1', plano: '116', centro: '4', valor: 100 }, { mes: 1, empresa: '2', plano: '116', centro: '4', valor: 50 },
    { mes: 2, empresa: '1', plano: '116', centro: '4', valor: 70 }, { mes: 1, empresa: '1', plano: '116', centro: '', valor: 5 },
  ];
  const r = aplicarOrcamento(base, { ano: 2026, empresa: '1', centro: '4', valores: [{ plano: '116', mes: 1, valor: 120 }, { plano: '116', mes: 2, valor: 0 }, { plano: '94', mes: 3, valor: 9 }] });
  assert.equal(r.gravados, 2);
  assert.equal(r.apagados, 1);
  assert.deepEqual(r.itens, [
    { mes: 1, empresa: '1', plano: '116', centro: '', valor: 5 }, { mes: 1, empresa: '1', plano: '116', centro: '4', valor: 120 },
    { mes: 1, empresa: '2', plano: '116', centro: '4', valor: 50 }, { mes: 3, empresa: '1', plano: '94', centro: '4', valor: 9 },
  ]);
  assert.equal(aplicarOrcamento(base, { ano: 2026, empresa: '1', centro: '4', valores: [{ plano: '94', mes: 5, valor: 0 }] }).apagados, 0, 'zero where nothing was');
});

test('somarRealizado: by month, company, plan and centre from the rateio; entries positive, exits negative; transfers without rateio count nothing', () => {
  const v = somarRealizado([
    { data: '2026-03-05', empresa: '1', natureza: 'S', rateio: [{ plano: '116', centro: '4', valor: 100 }, { plano: '226', centro: '4', valor: 2.5 }] },
    { data: '2026-03-20', empresa: '1', natureza: 'S', rateio: [{ plano: '116', centro: '4', valor: 50.1 }] },
    { data: '2026-03-21', empresa: '1', natureza: 'E', rateio: [{ plano: '116', centro: '4', valor: 150.1 }] },
    { data: '2026-04-02', empresa: '2', natureza: 'E', rateio: [{ plano: '94', centro: '', valor: 1000 }] },
    { data: '2026-04-03', empresa: '2', natureza: 'S', rateio: [] },
  ]);
  assert.deepEqual(v, { '03|1|226|4': -2.5, '04|2|94|': 1000 }, 'the 116 of March nets to zero and leaves');
});

test('erpOrcamentoGravar and erpOrcamentoRealizado through the service', async () => {
  const { service, estado } = montar([], [{ data: '2025-07-01', empresa: '1', natureza: 'S', rateio: [{ plano: '116', centro: '4', valor: 10 }] }]);
  assert.deepEqual(await service.gravar('adm', { ano: 2026, empresa: '1', centro: '', valores: [{ plano: '116', mes: 1, valor: 10 }] }), { gravados: 1, apagados: 0 });
  assert.equal(estado.ano, 2026);
  assert.equal(estado.historico[0].colecao, 'erp-orcamento');
  await assert.rejects(service.gravar('adm', { ano: 2026, valores: [{ plano: '10', mes: 1, valor: 1 }] }), (e) => e.code === 'invalid-argument');
  assert.deepEqual(await service.realizado('adm', { ano: 2025 }), { movimentos: 1, chaves: 1 });
  assert.deepEqual(estado.de, ['2025-01-01', '2025-12-31']);
  assert.deepEqual(estado.realizado, { ano: 2025, valores: { '07|1|116|4': -10 }, n: 1 });
  await assert.rejects(service.realizado('adm', { ano: 'x' }), (e) => e.code === 'invalid-argument');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CACHE_ERP_MS, createAlmoxarifadoMaquinasService, dataDoErp, fimDeHojeBrasilia, gastoDoErp, maquinaDoErp, pessoaDoErp,
} from '../lib/almoxarifadoMaquinas.js';

// Linhas no formato das Queries 113, 114 e 54 do Elevor (2026-12-11).
const l113 = (cod, descricao, extra = {}) => ({
  cod_subcentro: cod, descricao, situacao_subcentro: 0, situacao_vinculo: 0, cod_centro_custo: 8, centro_custo: 'MAQUINAS',
  centros_ligados: '6,8', ultima_alteracao: '2026-08-21T14:14:10', data_aquisicao: null, cod_empresa_aquisicao: null,
  numero_nota_aquisicao: null, fornecedor_aquisicao: null, valor_aquisicao: null, qtd_notas: 2, primeira_nota: '2026-08-21T00:00:00',
  ultima_nota: '2026-09-30T00:00:00', gasto_notas: 2707.47, ...extra,
});
const l114 = (cod, nome, extra = {}) => ({ cod_pessoa: cod, nome, fantasia: null, funcionario: 1, ativo: 1, notas_almox_12m: 0, ultima_nota_almox: null, ...extra });

test('máquinas do ERP: a linha da 113 vira máquina; compra vazia fica null; sem código é descartada', () => {
  assert.deepEqual(maquinaDoErp(l113(206, ' BATE-ESTACA ')), {
    codigo: '206', nome: 'BATE-ESTACA', situacao: 0, situacaoVinculo: 0, centroCusto: '8 - MAQUINAS', centrosLigados: '6,8',
    ultimaAlteracao: '2026-08-21T14:14', aquisicao: { data: null, empresa: null, nota: null, fornecedor: null, valor: null },
    notas: { quantidade: 2, primeira: '2026-08-21', ultima: '2026-09-30', gasto: 2707.47 },
  });
  assert.equal(maquinaDoErp(l113(null, 'X')), null);
  assert.equal(maquinaDoErp(l113(110, 'GERADOR', { qtd_notas: 0, gasto_notas: null, primeira_nota: null })).notas.gasto, 0);
  assert.equal(dataDoErp('2026-12-01 08:30:00'), '2026-12-01T08:30');
  assert.equal(dataDoErp('lixo'), null);
});

test('pessoas do ERP: 114 com nome (ou fantasia), funcionário e ativo como booleanos', () => {
  assert.deepEqual(pessoaDoErp(l114(901, 'ADAO  LEMOS', { notas_almox_12m: 3, ultima_nota_almox: '2026-11-30T00:00:00' })),
    { id: '901', nome: 'ADAO LEMOS', funcionario: true, ativo: true, notasAlmox12m: 3, ultimaNotaAlmox: '2026-11-30' });
  assert.equal(pessoaDoErp(l114(5, '', { fantasia: 'Zé' })).nome, 'Zé');
  assert.equal(pessoaDoErp(l114(6, '', {})), null);
  assert.equal(pessoaDoErp(l114(7, 'Ex', { funcionario: 0, ativo: 0 })).ativo, false);
});

test('gastos do ERP: a 54 vira nota com o valor do resultado (negativo na despesa)', () => {
  assert.deepEqual(gastoDoErp({ data: '2026-01-07T00:00:00', empresa: 'ARTEBASE', conta: '3.2.3.02.07', conta_descricao: 'PECAS', natureza: 'despesa', numero_nota: 11010, fornecedor: 'COML', valor_rateio: 729.9, valor_resultado: -729.9 }),
    { data: '2026-01-07', empresa: 'ARTEBASE', conta: '3.2.3.02.07', contaDescricao: 'PECAS', natureza: 'DESPESA', numeroNota: '11010', fornecedor: 'COML', valor: -729.9 });
  assert.equal(fimDeHojeBrasilia(Date.UTC(2026, 11, 12, 2, 0)), '2026-12-11 23:59:59');
});

test('máquinas do ERP: só quem vê a área almoxarifado; consultas fixas; cache de 10 minutos; erro não fica em cache', async () => {
  let agora = 1_000;
  const pedidos = [];
  let falhar = false;
  const service = createAlmoxarifadoMaquinasService({
    async getEmployee(uid) { return { ver: { ativo: true, perfis: {}, areas: { almoxarifado: 'ver' } }, log: { ativo: true, perfis: {}, areas: { logistica: 'editar' } } }[uid]; },
    async consultar(id, parametros) {
      pedidos.push([id, parametros]);
      if (falhar) throw new Error('ERP fora');
      if (id === 113) return [l113(43, 'GERADOR B'), l113(42, 'GERADOR A'), l113(null, 'sem código')];
      if (id === 114) return [l114(2, 'BRUNO'), l114(1, 'ANA')];
      return [{ data: '2025-07-17T00:00:00', valor_resultado: 1 }, { data: '2026-06-01T00:00:00', valor_resultado: -2 }];
    },
  }, () => agora);
  const r = await service('ver');
  assert.deepEqual(r.maquinas.map((m) => m.codigo), ['42', '43']);
  assert.deepEqual(r.pessoas.map((p) => p.nome), ['ANA', 'BRUNO']);
  assert.deepEqual(pedidos, [[113, { CentroCusto: '8' }], [114, {}]]);
  await service('ver', { acao: 'lista' });
  assert.equal(pedidos.length, 2, 'cache');
  const g = await service('ver', { acao: 'gastos', subcentro: '43' });
  assert.deepEqual(g.gastos.map((x) => x.data), ['2026-06-01', '2025-07-17']);
  assert.deepEqual(pedidos[2], [54, { CentroCusto: '8', SubCentro: '43', DataInicial: '2025-01-01 00:00:00', DataFinal: fimDeHojeBrasilia(1_000) }]);
  agora += CACHE_ERP_MS;
  falhar = true;
  await assert.rejects(service('ver'));
  falhar = false;
  await service('ver');
  assert.equal(pedidos.filter(([id]) => id === 113).length, 3, 'a falha não ficou em cache');
  await assert.rejects(service(undefined), (e) => e.code === 'unauthenticated');
  await assert.rejects(service('log'), (e) => e.code === 'permission-denied');
  await assert.rejects(service('ver', { acao: 'sql' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(service('ver', { acao: 'gastos', subcentro: '1; drop' }), (e) => e.code === 'invalid-argument');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAlmoxarifadoPessoasService } from '../lib/almoxarifadoPessoas.js';
import { QUADRO_CURRICULOS } from '../lib/logisticaPessoas.js';

const item = (id, nome, extra = {}) => ({ id, nome, item_pai_id: null, arquivado_em: null, excluido_em: null, valores: {}, ...extra });

test('almoxarifado: só quem vê a área almoxarifado, ou adm2, ativos; nomes do Banco de Currículos', async () => {
  const funcionarios = {
    ver: { ativo: true, perfis: {}, areas: { almoxarifado: 'ver' } },
    editar: { ativo: true, perfis: {}, areas: { almoxarifado: 'editar' } },
    adm: { ativo: true, perfis: { adm2: true } },
    log: { ativo: true, perfis: {}, areas: { logistica: 'editar' } },
    inativo: { ativo: false, perfis: {}, areas: { almoxarifado: 'editar' } },
  };
  const pedidos = [];
  const service = createAlmoxarifadoPessoasService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async itensDoQuadro(id) {
      pedidos.push(id);
      return [item(2, 'Bruno  Lima', { valores: { 9: 'Auxiliar' } }), item(1, 'Ana'), item(3, 'Arquivado', { arquivado_em: '2026-11-01 10:00:00' })];
    },
  });
  for (const uid of ['ver', 'editar', 'adm']) {
    assert.deepEqual(await service(uid), { pessoas: [{ id: '1', nome: 'Ana' }, { id: '2', nome: 'Bruno Lima' }] });
  }
  assert.deepEqual([...new Set(pedidos)], [QUADRO_CURRICULOS]);
  await assert.rejects(service(undefined), (e) => e.code === 'unauthenticated');
  for (const uid of ['log', 'inativo', 'nao-existe']) await assert.rejects(service(uid), (e) => e.code === 'permission-denied');
});

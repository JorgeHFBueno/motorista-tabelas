import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOGOS, conferirItem, createErpCatalogosService } from '../lib/erpCatalogos.js';

const funcionarios = {
  adm: { ativo: true, perfis: { adm2: true } },
  erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } },
  inativo: { ativo: false, perfis: { adm2: true } },
};

function montar(itensIniciais, esperado = 'unidades') {
  const estado = { itens: itensIniciais, gravacoes: 0, uid: null };
  const service = createErpCatalogosService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async atualizar(catalogo, uid, mudar) {
      assert.equal(catalogo, esperado);
      estado.itens = mudar(estado.itens);
      estado.gravacoes += 1;
      estado.uid = uid;
    },
  });
  return { estado, service };
}

test('erpCatalogoGravar: only an active adm2', async () => {
  const { estado, service } = montar([]);
  const dados = { catalogo: 'unidades', novo: true, item: { sigla: 'M3', descricao: 'METRO CÚBICO' } };
  await assert.rejects(service(undefined, dados), (e) => e.code === 'unauthenticated');
  for (const uid of ['erp', 'inativo', 'nao-existe']) await assert.rejects(service(uid, dados), (e) => e.code === 'permission-denied');
  assert.equal(estado.gravacoes, 0);
});

test('erpCatalogoGravar: a new unit enters sorted and normalized; editing keeps the key; no repeated key', async () => {
  const { estado, service } = montar([{ sigla: 'UN', descricao: 'UNIDADE' }, { sigla: 'KG', descricao: 'QUILOGRAMA' }]);
  assert.deepEqual(await service('adm', { catalogo: 'unidades', novo: true, item: { sigla: ' m3 ', descricao: 'metro  cúbico' } }),
    { item: { sigla: 'M3', descricao: 'METRO CÚBICO' } });
  assert.deepEqual(estado.itens.map((i) => i.sigla), ['KG', 'M3', 'UN']);
  assert.equal(estado.uid, 'adm');
  await service('adm', { catalogo: 'unidades', novo: false, item: { sigla: 'UN', descricao: 'UNIDADE (PEÇA AVULSA)' } });
  assert.deepEqual(estado.itens.find((i) => i.sigla === 'UN'), { sigla: 'UN', descricao: 'UNIDADE (PEÇA AVULSA)' });
  await assert.rejects(service('adm', { catalogo: 'unidades', novo: true, item: { sigla: 'kg', descricao: 'X' } }), (e) => e.code === 'already-exists');
  await assert.rejects(service('adm', { catalogo: 'unidades', novo: false, item: { sigla: 'ZZ', descricao: 'X' } }), (e) => e.code === 'not-found');
  assert.equal(estado.itens.length, 3);
});

test('erpCatalogoGravar: invalid input fails before writing', async () => {
  const { estado, service } = montar([]);
  for (const dados of [
    { catalogo: 'pessoas', novo: true, item: { sigla: 'X' } },
    { catalogo: 'toString', novo: true, item: { sigla: 'X' } },
    { catalogo: 'unidades', item: { sigla: 'X' } },
    { catalogo: 'unidades', novo: true, item: { sigla: '' } },
    { catalogo: 'unidades', novo: true, item: { sigla: 'M 3' } },
    { catalogo: 'unidades', novo: true, item: { sigla: 'ABCDEFG' } },
    { catalogo: 'unidades', novo: true, item: { sigla: 'X', outro: 'y' } },
    { catalogo: 'unidades', novo: true, item: { sigla: 3 } },
    { catalogo: 'unidades', novo: true, item: { sigla: 'X', descricao: 'D'.repeat(61) } },
  ]) await assert.rejects(service('adm', dados), (e) => e.code === 'invalid-argument');
  assert.equal(estado.gravacoes, 0);
  assert.deepEqual(conferirItem(CATALOGOS.unidades, { sigla: 'cx' }), { sigla: 'CX', descricao: '' });
});

test('erpCatalogoGravar: a new brand by name; a near-duplicate name (accents, spaces, punctuation) is refused', async () => {
  const { estado, service } = montar([{ descricao: 'NOBRE TINTAS' }, { descricao: 'TRAMONTINA' }], 'marcas');
  assert.deepEqual(await service('adm', { catalogo: 'marcas', novo: true, item: { descricao: ' Faber-Castell ' } }), { item: { descricao: 'FABER-CASTELL' } });
  assert.deepEqual(estado.itens.map((i) => i.descricao), ['FABER-CASTELL', 'NOBRE TINTAS', 'TRAMONTINA']);
  for (const descricao of ['nobre-tintas', 'Nobre  Tintas', 'TRAMONTINÁ', 'faber castell']) {
    await assert.rejects(service('adm', { catalogo: 'marcas', novo: true, item: { descricao } }),
      (e) => e.code === 'already-exists' && /^Já existe a marca /.test(e.message));
  }
  await assert.rejects(service('adm', { catalogo: 'marcas', novo: true, item: { descricao: '' } }), (e) => e.code === 'invalid-argument');
  await assert.rejects(service('adm', { catalogo: 'marcas', novo: true, item: { descricao: 'X', sigla: 'Y' } }), (e) => e.code === 'invalid-argument');
  assert.equal(estado.itens.length, 3);
});

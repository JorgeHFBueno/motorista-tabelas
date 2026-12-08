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

test('erpCatalogoGravar: a new group gets the next code; same-parent near-duplicate refused; parent must exist and not loop', async () => {
  const { estado, service } = montar([
    { codigo: '16', descricao: 'VEÍCULOS', pai: '', familia: '07' }, { codigo: '18', descricao: 'FILTROS', pai: '16', familia: '07' },
    { codigo: '24', descricao: 'AR CABINE', pai: '18', familia: '07' }, { codigo: '42', descricao: 'MAQUINÁRIO', pai: '', familia: '07' },
    { codigo: '45', descricao: 'PEÇAS', pai: '16', familia: '07' },
  ], 'grupos-produtos');
  assert.deepEqual(await service('adm', { catalogo: 'grupos-produtos', novo: true, item: { codigo: '', descricao: ' peças ', pai: '42', familia: '07' } }),
    { item: { codigo: '46', descricao: 'PEÇAS', pai: '42', familia: '07' } });
  assert.deepEqual(await service('adm', { catalogo: 'grupos-produtos', novo: true, item: { codigo: '5', descricao: 'Pneus', pai: '16', familia: '07' } }),
    { item: { codigo: '47', descricao: 'PNEUS', pai: '16', familia: '07' } });
  assert.deepEqual(estado.itens.map((i) => i.codigo), ['16', '18', '24', '42', '45', '46', '47']);
  await assert.rejects(service('adm', { catalogo: 'grupos-produtos', novo: true, item: { descricao: 'Pecas', pai: '16', familia: '07' } }),
    (e) => e.code === 'already-exists' && e.message === 'Já existe o grupo PEÇAS no mesmo grupo pai.');
  await assert.rejects(service('adm', { catalogo: 'grupos-produtos', novo: true, item: { descricao: 'X', pai: '99', familia: '07' } }),
    (e) => e.code === 'invalid-argument' && /Não existe o grupo pai 99/.test(e.message));
  // Moving FILTROS into its own grandchild (AR CABINE) would loop; moving it under MAQUINÁRIO is fine.
  for (const pai of ['24', '18']) {
    await assert.rejects(service('adm', { catalogo: 'grupos-produtos', novo: false, item: { codigo: '18', descricao: 'FILTROS', pai, familia: '07' } }),
      (e) => e.code === 'invalid-argument' && /dentro dele mesmo/.test(e.message));
  }
  await service('adm', { catalogo: 'grupos-produtos', novo: false, item: { codigo: '18', descricao: 'FILTROS', pai: '42', familia: '04' } });
  assert.deepEqual(estado.itens.find((i) => i.codigo === '18'), { codigo: '18', descricao: 'FILTROS', pai: '42', familia: '04' });
  for (const item of [{ descricao: 'X', pai: '', familia: '55' }, { descricao: 'X', pai: 'A', familia: '07' }, { descricao: '', pai: '', familia: '07' }]) {
    await assert.rejects(service('adm', { catalogo: 'grupos-produtos', novo: true, item }), (e) => e.code === 'invalid-argument');
  }
  await assert.rejects(service('adm', { catalogo: 'grupos-produtos', novo: false, item: { descricao: 'X', familia: '07' } }), (e) => e.code === 'invalid-argument');
  assert.equal(estado.itens.length, 7);
});

test('erpCatalogoGravar: cities keep the name case, digits-only CEP/IBGE, comma rate; near-duplicate only in the same UF', async () => {
  const { estado, service } = montar([{ codigo: '4928', nome: 'Estrela', uf: 'RS', ibge: '4307807', cep: '', tom: '', aliquotaISS: '' }], 'cidades');
  assert.deepEqual(await service('adm', { catalogo: 'cidades', novo: true, item: { nome: ' Bom  Jesus ', uf: 'rs', ibge: '4302', cep: '', tom: '', aliquotaISS: '' } }).catch((e) => e.message),
    'ibge: 7 números.');
  assert.deepEqual(await service('adm', { catalogo: 'cidades', novo: true, item: { nome: ' Bom  Jesus ', uf: 'rs', ibge: '4302303', cep: '95290-000', tom: '', aliquotaISS: '2,5' } }),
    { item: { codigo: '4929', nome: 'Bom Jesus', uf: 'RS', ibge: '4302303', cep: '95290000', tom: '', aliquotaISS: '2.5' } });
  await assert.rejects(service('adm', { catalogo: 'cidades', novo: true, item: { nome: 'ESTRELA', uf: 'RS' } }), (e) => e.code === 'already-exists');
  await service('adm', { catalogo: 'cidades', novo: true, item: { nome: 'Estrela', uf: 'SC' } });
  await assert.rejects(service('adm', { catalogo: 'cidades', novo: true, item: { nome: 'X', uf: 'RS', aliquotaISS: '12' } }), (e) => e.code === 'invalid-argument');
  assert.deepEqual(estado.itens.map((i) => `${i.codigo} ${i.nome} ${i.uf}`), ['4928 Estrela RS', '4929 Bom Jesus RS', '4930 Estrela SC']);
});

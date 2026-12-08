import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codigoDaBase, conferirProduto, createErpProdutosService, digitoVerificador, mudancas, parteDoIndice } from '../lib/erpProdutos.js';

const funcionarios = {
  adm: { ativo: true, perfis: { adm2: true } },
  erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } },
  inativo: { ativo: false, perfis: { adm2: true } },
};
const catalogos = { grupos: ['8', '10', '14'], marcas: ['TRAMONTINA', 'MULT'], unidades: ['UN', 'PC', 'KG'] };
const base = {
  descricao: 'Pilar P01', descricaoReduzida: '', referencia: 'OBRA X', observacoes: '', ncm: '68109100', cest: '', origem: '0',
  pesoBruto: 785, pesoLiquido: 785, largura: 0.25, altura: 0.4, comprimento: 4.83, custoCotacao: 0, precoVenda: 0,
  permiteVendaFracionada: false, ativo: true, tipo: 'peca', grupo: '10', marca: '', unidadeVenda: 'PC', unidadeCompra: 'PC',
};

function montar({ produtos = {}, indice = {}, proximaBase = 7006 } = {}) {
  const estado = { produtos: structuredClone(produtos), indice: structuredClone(indice), proximaBase, historico: [], transacoes: 0 };
  const service = createErpProdutosService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async catalogos() { return catalogos; },
    async transacao(fn) {
      // Como o Firestore: as gravações só valem se a função terminar sem erro.
      const pend = [];
      const r = await fn({
        async lerProduto(c) { return estado.produtos[c] ? structuredClone(estado.produtos[c]) : null; },
        async lerContador() { return estado.proximaBase; },
        async lerIndice(p) { return structuredClone(estado.indice[p] ?? []); },
        gravarProduto(c, d) { pend.push(() => { estado.produtos[c] = d; }); },
        gravarContador(n) { pend.push(() => { estado.proximaBase = n; }); },
        gravarIndice(p, itens) { pend.push(() => { estado.indice[p] = itens; }); },
        gravarHistorico(h) { pend.push(() => estado.historico.push(h)); },
      });
      for (const f of pend) f();
      estado.transacoes += 1;
      return r;
    },
  }, () => '2026-12-07');
  return { estado, service };
}

test('erpProdutoGravar: only an active adm2', async () => {
  const { estado, service } = montar();
  await assert.rejects(service(undefined, { produto: base }), (e) => e.code === 'unauthenticated');
  for (const uid of ['erp', 'inativo', 'nao-existe']) await assert.rejects(service(uid, { produto: base }), (e) => e.code === 'permission-denied');
  assert.equal(estado.transacoes, 0);
});

test('erpProdutoGravar: the check digit is the Elevor one (mod 11)', () => {
  assert.deepEqual([1000, 1001, 1002, 1003, 1004, 7005, 7006].map(digitoVerificador), [6, 4, 2, 0, 9, 0, 8]);
  assert.equal(codigoDaBase(7006), '70068');
  assert.equal(parteDoIndice('70068'), 'produtos-0');
});

test('erpProdutoGravar: a new product gets the next code with the check digit, empty lists, the index entry and a history record', async () => {
  // 70068 is taken (e.g. written by the cleaning): the counter skips it.
  const { estado, service } = montar({ produtos: { 70068: { codigo: '70068', descricao: 'OCUPADO' } }, indice: { 'produtos-0': [{ codigo: '10006' }] } });
  const r = await service('adm', { produto: { ...base, descricao: '  Pilar   P01 ', unidadeVenda: 'pc' } });
  assert.deepEqual(r, { codigo: '70076' });
  assert.equal(estado.proximaBase, 7008);
  const p = estado.produtos['70076'];
  assert.deepEqual([p.codigo, p.descricao, p.unidadeVenda, p.dataCadastro, p.atualizadoPor], ['70076', 'Pilar P01', 'PC', '2026-12-07', 'adm']);
  assert.deepEqual([p.icms, p.fornecedores, p.codigosFornecedor, p.estoques, p.formulacoes], [[], [], [], [], []]);
  assert.deepEqual(estado.indice['produtos-0'].map((i) => i.codigo), ['10006', '70076']);
  assert.deepEqual(estado.indice['produtos-0'][1], {
    codigo: '70076', descricao: 'Pilar P01', reduzida: '', referencia: 'OBRA X', ncm: '68109100', unidade: 'PC', grupo: '10', marca: '', tipo: 'peca', ativo: true, custo: 0, preco: 0,
    estoque: 0,
  });
  assert.deepEqual([estado.historico[0].acao, estado.historico[0].codigo, estado.historico[0].uid, estado.historico[0].mudancas.descricao], ['inclusao', '70076', 'adm', { depois: 'Pilar P01' }]);
});

test('erpProdutoGravar: editing keeps the lists and Elevor fields, updates the index entry and records only what changed', async () => {
  const estoques = [{ empresa: '1', tipo: '1', saldo: 4 }, { empresa: '3', tipo: '1', saldo: -1.5 }, { empresa: '1', tipo: '3', cliente: '509', saldo: 2 }];
  const formulacoes = [{ codigo: '100', padrao: true, itens: [{ componente: '35', quantidade: 525 }] }];
  const existente = { ...base, codigo: '10006', dataCadastro: '2023-05-02', icms: [{ uf: 'I', csosn: '102' }], fornecedores: ['1672'], codigosFornecedor: [], estoques, formulacoes, importadoEm: 'T' };
  const { estado, service } = montar({ produtos: { 10006: existente }, indice: { 'produtos-2': [{ codigo: '10006', descricao: 'Pilar P01' }, { codigo: '10014' }] } });
  assert.deepEqual(await service('adm', { codigo: '10006', produto: { ...base, descricao: 'Pilar P01 novo', ativo: false, marca: 'MULT' } }), { codigo: '10006' });
  const p = estado.produtos['10006'];
  assert.deepEqual([p.descricao, p.ativo, p.marca, p.dataCadastro, p.importadoEm], ['Pilar P01 novo', false, 'MULT', '2023-05-02', 'T']);
  assert.deepEqual([p.icms, p.fornecedores, p.estoques, p.formulacoes], [[{ uf: 'I', csosn: '102' }], ['1672'], estoques, formulacoes]);
  assert.equal(estado.indice['produtos-2'][0].estoque, 2.5, 'own stock (type 1) in the index');
  assert.deepEqual(estado.indice['produtos-2'].map((i) => [i.codigo, i.descricao ?? '', i.ativo ?? null]), [['10006', 'Pilar P01 novo', false], ['10014', '', null]]);
  assert.deepEqual(estado.historico[0].mudancas, { descricao: { antes: 'Pilar P01', depois: 'Pilar P01 novo' }, ativo: { antes: true, depois: false }, marca: { antes: '', depois: 'MULT' } });
  assert.equal(estado.proximaBase, 7006, 'editing does not touch the counter');
  await assert.rejects(service('adm', { codigo: '99990', produto: base }), (e) => e.code === 'not-found');
});

test('erpProdutoGravar: invalid input fails before writing', async () => {
  const { estado, service } = montar();
  for (const [produto, msg] of [
    [{ ...base, descricao: ' ' }, /descrição/], [{ ...base, descricao: 'x'.repeat(121) }, /120/], [{ ...base, grupo: '99' }, /grupo 99/],
    [{ ...base, marca: 'BOSCH' }, /marca BOSCH/], [{ ...base, unidadeVenda: 'M3' }, /unidade M3/], [{ ...base, ncm: '6810' }, /NCM/],
    [{ ...base, cest: '00' }, /CEST/], [{ ...base, origem: '9' }, /Origem/], [{ ...base, pesoBruto: -1 }, /pesoBruto/], [{ ...base, pesoBruto: '785' }, /pesoBruto/],
    [{ ...base, ativo: 'sim' }, /ativo/], [{ ...base, tipo: 'peça' }, /Tipo/], [{ ...base, outro: 1 }, /desconhecido/],
    [{ ...base, servico: { listaLC116: '702' } }, /LC 116/], [{ ...base, servico: { cnae: '43' } }, /CNAE/], [{ ...base, servico: { aliquotaISS: 120 } }, /aliquotaISS/],
  ]) await assert.rejects(service('adm', { produto }), (e) => e.code === 'invalid-argument' && msg.test(e.message), JSON.stringify(produto).slice(0, 80));
  await assert.rejects(service('adm', { codigo: 'abc', produto: base }), (e) => e.code === 'invalid-argument');
  assert.equal(estado.transacoes, 0);
  assert.deepEqual(conferirProduto({ ...base, servico: { listaLC116: '07.02', cnae: '43.99-1-99', aliquotaISS: 3 } }, catalogos).servico,
    { listaLC116: '07.02', calcularISS: false, aliquotaISS: 3, cnae: '4399199', calcularIRRF: false, aliquotaIRRF: 0, reterCSLL: false });
  assert.deepEqual(mudancas({ a: 1, b: [1] }, { a: 1, b: [2] }), { b: { antes: [1], depois: [2] } });
});

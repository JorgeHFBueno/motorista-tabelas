import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cnpjValido, conferirPessoa, cpfValido, createErpPessoasService, parteDoIndice } from '../lib/erpPessoas.js';

const funcionarios = {
  adm: { ativo: true, perfis: { adm2: true } },
  erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } },
  inativo: { ativo: false, perfis: { adm2: true } },
};
const cidades = new Map([['4928', { nome: 'Estrela', uf: 'RS' }], ['10', { nome: 'Porto Alegre', uf: 'RS' }]]);
const base = {
  tipo: 'J', nome: 'Construtora Teste', fantasia: '', documento: '00.000.000/0001-91', inscricaoEstadual: 'isento', inscricaoMunicipal: '', cnae: '',
  cep: '95880-000', endereco: 'Rua A', numero: '10', complemento: '', bairro: 'Centro', cidade: '4928', pontoReferencia: '', observacao: '',
  contribuinteICMS: '1', optanteSimples: '', atividadeFiscal: '1', produtorRural: '', vendedor: '', empresaPadrao: '',
  cliente: true, fornecedor: false, transportador: false, ativo: true, contribuinteCBSIBS: false, naoTransmitirNFe: false,
};

function montar({ pessoas = {}, indices = {}, proximo = 12611 } = {}) {
  const estado = { pessoas: structuredClone(pessoas), indices: structuredClone(indices), proximo, historico: [], transacoes: 0 };
  const service = createErpPessoasService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async cidades() { return cidades; },
    async transacao(fn) {
      const pend = [];
      const r = await fn({
        async lerPessoa(c) { return estado.pessoas[c] ? structuredClone(estado.pessoas[c]) : null; },
        async lerContador() { return estado.proximo; },
        async lerIndices() { return { 'pessoas-0': structuredClone(estado.indices['pessoas-0'] ?? []), 'pessoas-1': structuredClone(estado.indices['pessoas-1'] ?? []) }; },
        gravarPessoa(c, d) { pend.push(() => { estado.pessoas[c] = d; }); },
        gravarContador(n) { pend.push(() => { estado.proximo = n; }); },
        gravarIndice(p, itens) { pend.push(() => { estado.indices[p] = itens; }); },
        gravarHistorico(h) { pend.push(() => estado.historico.push(h)); },
      });
      for (const f of pend) f();
      estado.transacoes += 1;
      return r;
    },
  }, () => '2026-12-08');
  return { estado, service };
}

test('erpPessoaGravar: only an active adm2', async () => {
  const { estado, service } = montar();
  await assert.rejects(service(undefined, { pessoa: base }), (e) => e.code === 'unauthenticated');
  for (const uid of ['erp', 'inativo', 'nao-existe']) await assert.rejects(service(uid, { pessoa: base }), (e) => e.code === 'permission-denied');
  assert.equal(estado.transacoes, 0);
});

test('erpPessoaGravar: CPF and CNPJ check digits', () => {
  assert.deepEqual(['52998224725', '52998224724', '00000000000'].map(cpfValido), [true, false, false]);
  assert.deepEqual(['00000000000191', '00000000000190'].map(cnpjValido), [true, false]);
  assert.equal(parteDoIndice('12611'), 'pessoas-1');
});

test('erpPessoaGravar: a new person gets the next code, UF from the city, empty lists, the index entry and a duplicate-document notice', async () => {
  const { estado, service } = montar({ pessoas: { 12611: { codigo: '12611' } }, indices: { 'pessoas-0': [{ codigo: '508', documento: '00000000000191' }] } });
  const r = await service('adm', { pessoa: { ...base, nome: '  Construtora   Teste ' } });
  assert.deepEqual(r, { codigo: '12612', aviso: 'Outras pessoas com o mesmo CNPJ: 508.' });
  assert.equal(estado.proximo, 12613);
  const p = estado.pessoas['12612'];
  assert.deepEqual([p.nome, p.documento, p.cep, p.uf, p.inscricaoEstadual, p.dataCadastro, p.atualizadoPor], ['Construtora Teste', '00000000000191', '95880000', 'RS', 'ISENTO', '2026-12-08', 'adm']);
  assert.deepEqual([p.telefones, p.emails, p.veiculos], [[], [], []]);
  assert.deepEqual(estado.indices['pessoas-0'].map((i) => i.codigo), ['508', '12612']);
  assert.deepEqual(estado.indices['pessoas-0'][1], {
    codigo: '12612', nome: 'Construtora Teste', fantasia: '', tipo: 'J', documento: '00000000000191', cidade: 'Estrela', uf: 'RS', telefone: '',
    cliente: true, fornecedor: false, transportador: false, ativo: true,
  });
  assert.equal(estado.historico[0].acao, 'inclusao');
});

test('erpPessoaGravar: editing keeps phones, e-mails and vehicles, moves city and records only what changed', async () => {
  const existente = { ...base, codigo: '7', documento: '00000000000191', cep: '95880000', uf: 'RS', inscricaoEstadual: 'ISENTO', telefones: [{ numero: '(51) 3712-0000' }], emails: [{ email: 'a@b.com' }], veiculos: [], importadoEm: 'T', dataCadastro: '2024-03-12' };
  const { estado, service } = montar({ pessoas: { 7: existente }, indices: { 'pessoas-1': [{ codigo: '7', nome: 'Construtora Teste' }] } });
  assert.deepEqual(await service('adm', { codigo: '7', pessoa: { ...base, cidade: '10', fornecedor: true } }), { codigo: '7', aviso: '' });
  const p = estado.pessoas['7'];
  assert.deepEqual([p.cidade, p.uf, p.fornecedor, p.telefones, p.emails, p.importadoEm, p.dataCadastro], ['10', 'RS', true, [{ numero: '(51) 3712-0000' }], [{ email: 'a@b.com' }], 'T', '2024-03-12']);
  assert.deepEqual(estado.indices['pessoas-1'][0].cidade, 'Porto Alegre');
  assert.equal(estado.indices['pessoas-1'][0].telefone, '(51) 3712-0000');
  assert.deepEqual(estado.historico[0].mudancas, { cidade: { antes: '4928', depois: '10' }, fornecedor: { antes: false, depois: true } });
  assert.equal(estado.proximo, 12611);
  await assert.rejects(service('adm', { codigo: '99', pessoa: base }), (e) => e.code === 'not-found');
});

test('erpPessoaGravar: invalid input fails before writing', async () => {
  const { estado, service } = montar();
  for (const [pessoa, msg] of [
    [{ ...base, tipo: 'X' }, /Tipo/], [{ ...base, nome: ' ' }, /nome/], [{ ...base, documento: '00000000000190' }, /CNPJ inválido/],
    [{ ...base, tipo: 'F', documento: '00000000000191' }, /CPF inválido/], [{ ...base, cidade: '99' }, /cidade 99/], [{ ...base, cidade: '' }, /Informe a cidade/],
    [{ ...base, cep: '958' }, /CEP/], [{ ...base, contribuinteICMS: '3' }, /Contribuinte/], [{ ...base, cliente: 'sim' }, /cliente/],
    [{ ...base, rg: '123' }, /desconhecido/], [{ ...base, nome: 'x'.repeat(121) }, /120/],
  ]) await assert.rejects(service('adm', { pessoa }), (e) => e.code === 'invalid-argument' && msg.test(e.message), JSON.stringify(pessoa).slice(0, 60));
  assert.equal(estado.transacoes, 0);
  assert.equal(conferirPessoa({ ...base, tipo: 'F', documento: '' }, cidades).documento, '', 'empty document is accepted');
});

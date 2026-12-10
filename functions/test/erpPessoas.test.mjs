import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { cnpjValido, conferirContasPessoa, conferirPessoa, conferirSensiveis, cpfValido, createErpPessoaRevelarService, createErpPessoasService, parteDoIndice } from '../lib/erpPessoas.js';
import { cifrar, decifrar } from '../lib/erpCifra.js';

const CHAVE = randomBytes(32);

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
    cifrar: (v) => cifrar(v, CHAVE),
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

test('erpPessoaGravar: RG and birth date are stored encrypted, only when sent; history says what changed, never the value; legal entity clears them', async () => {
  const fisica = { ...base, tipo: 'F', documento: '529.982.247-25' };
  const { estado, service } = montar();
  const { codigo } = await service('adm', { pessoa: fisica, sensiveis: { rg: ' 12.345.678-9 ', nascimento: '1980-05-17' } });
  const p = estado.pessoas[codigo];
  assert.match(p.rgCifrado, /^cifra:v1:/);
  assert.equal(decifrar(p.rgCifrado, CHAVE), '12.345.678-9');
  assert.equal(decifrar(p.nascimentoCifrado, CHAVE), '1980-05-17');
  const texto = JSON.stringify(estado.historico);
  assert.ok(!texto.includes('12.345.678-9') && !texto.includes('1980-05-17') && !texto.includes('cifra:v1:'), 'no value nor cipher in the history');
  assert.deepEqual(estado.historico[0].mudancas.rg, { alterado: true, informado: true });

  const rgAntes = p.rgCifrado;
  await service('adm', { codigo, pessoa: { ...fisica, nome: 'Outro Nome' } });
  assert.equal(estado.pessoas[codigo].rgCifrado, rgAntes, 'not sent: kept as it was');
  assert.equal(estado.historico[1].mudancas.rg, undefined);

  await service('adm', { codigo, pessoa: fisica, sensiveis: { nascimento: '' } });
  assert.equal(estado.pessoas[codigo].nascimentoCifrado, '');
  assert.deepEqual(estado.historico[2].mudancas.nascimento, { alterado: true, informado: false });

  await service('adm', { codigo, pessoa: { ...base } });
  assert.deepEqual([estado.pessoas[codigo].rgCifrado, estado.pessoas[codigo].nascimentoCifrado], ['', '']);
  assert.deepEqual(estado.historico[3].mudancas.rg, { alterado: true, informado: false });

  assert.equal(conferirSensiveis({ rg: 'x'.repeat(21) }, '2026-12-08'), 'RG: até 20 letras, números, ponto, hífen ou barra.');
  for (const n of ['2026-02-30', '1899-12-31', '2027-01-01', '17/05/1980']) assert.equal(conferirSensiveis({ nascimento: n }, '2026-12-08'), 'Nascimento: uma data de 1900 até hoje.', n);
  assert.equal(conferirSensiveis({ cpf: '1' }, '2026-12-08'), 'Campo desconhecido nos dados pessoais.');
  await assert.rejects(service('adm', { codigo, pessoa: fisica, sensiveis: { nascimento: '2030-01-01' } }), (e) => e.code === 'invalid-argument');
});

test('erpPessoaRevelar: only adm2; decrypts one field and records who saw it, without the value', async () => {
  const historico = [];
  const pessoas = { 7: { codigo: '7', rgCifrado: cifrar('MG-12.345', CHAVE), nascimentoCifrado: '' } };
  const revelar = createErpPessoaRevelarService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async lerPessoa(c) { return pessoas[c] ?? null; },
    async gravarHistorico(h) { historico.push(h); },
    decifrar: (t) => decifrar(t, CHAVE),
  });
  await assert.rejects(revelar('erp', { codigo: '7', campo: 'rg' }), (e) => e.code === 'permission-denied');
  await assert.rejects(revelar('adm', { codigo: '7', campo: 'cpf' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(revelar('adm', { codigo: '8', campo: 'rg' }), (e) => e.code === 'not-found');
  assert.deepEqual(await revelar('adm', { codigo: '7', campo: 'rg' }), { valor: 'MG-12.345' });
  assert.deepEqual(await revelar('adm', { codigo: '7', campo: 'nascimento' }), { valor: '' });
  assert.deepEqual(historico, [
    { uid: 'adm', colecao: 'erp-pessoas', codigo: '7', acao: 'visualizacao', campo: 'rg', informado: true },
    { uid: 'adm', colecao: 'erp-pessoas', codigo: '7', acao: 'visualizacao', campo: 'nascimento', informado: false },
  ]);
});

test('erpPessoaGravar: bank data (legal entity too) is stored encrypted as a whole list, with the account count in clear; empty list clears', async () => {
  const { estado, service } = montar();
  const conta = { numeroBanco: '748', banco: 'sicredi', agencia: '0258', digitoAgencia: '', conta: '12.345-6', digitoConta: '', titular: 'Construtora Teste',
    documentoTitular: '00.000.000/0001-91', chavePix: 'financeiro@teste.com', observacao: '', ativo: true };
  const { codigo } = await service('adm', { pessoa: base, sensiveis: { dadosBancarios: [conta, { chavePix: '+5551999990000' }] } });
  const p = estado.pessoas[codigo];
  assert.equal(p.dadosBancariosQuantidade, 2);
  const contas = decifrar(p.dadosBancariosCifrado, CHAVE);
  assert.deepEqual([contas[0].banco, contas[0].conta, contas[0].documentoTitular, contas[1].chavePix, contas[1].ativo], ['SICREDI', '123456', '00000000000191', '+5551999990000', true]);
  assert.ok(!JSON.stringify(estado.historico).includes('financeiro@teste.com'), 'no value in the history');
  assert.deepEqual(estado.historico[0].mudancas.dadosBancarios, { alterado: true, informado: true, contas: 2 });
  await service('adm', { codigo, pessoa: { ...base, nome: 'X' } });
  assert.equal(estado.pessoas[codigo].dadosBancariosCifrado, p.dadosBancariosCifrado, 'not sent: kept');
  await service('adm', { codigo, pessoa: base, sensiveis: { dadosBancarios: [] } });
  assert.deepEqual([estado.pessoas[codigo].dadosBancariosCifrado, estado.pessoas[codigo].dadosBancariosQuantidade], ['', 0]);
  assert.equal(conferirContasPessoa([{ banco: 'X' }]), 'Dados bancários, conta 1: informe a conta ou a chave PIX.');
  assert.equal(conferirContasPessoa([{ conta: '1' }]), 'Dados bancários, conta 1: informe a agência.');
  assert.equal(conferirContasPessoa([{ chavePix: 'a', documentoTitular: '111.111.111-11' }]), 'Dados bancários, conta 1: CPF ou CNPJ do titular inválido.');
  assert.equal(conferirContasPessoa([{ chavePix: 'a', senha: 'x' }]), 'Dados bancários, conta 1: campo desconhecido.');
  assert.equal(conferirContasPessoa(Array.from({ length: 11 }, () => ({ chavePix: 'a' }))), 'Dados bancários: até 10 contas.');
  const revelar = createErpPessoaRevelarService({
    async getEmployee(uid) { return funcionarios[uid]; }, async lerPessoa(c) { return estado.pessoas[c] ?? null; },
    async gravarHistorico() {}, decifrar: (t) => decifrar(t, CHAVE),
  });
  assert.deepEqual(await revelar('adm', { codigo, campo: 'dadosBancarios' }), { valor: [] });
});

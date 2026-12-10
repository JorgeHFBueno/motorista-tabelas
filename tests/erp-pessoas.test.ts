import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FILTROS_PESSOAS, filtrarPessoas, pessoaDaFicha, R, valoresDaPessoa, type EntradaPessoa, type PessoaErp, informado, sensiveisDaFicha, CONTA_VAZIA, contasDaFicha } from '../src/features/erp/pessoas/pessoasRegras';

// Pessoas do ERP com dados reais (The Manuscript, 01_FIRESTORE/COLECOES/erp-pessoas.md): a consulta sobre o índice compacto e o caminho
// ficha → Function (valores da ficha e a pessoa que vai para a erpPessoaGravar). Os documentos são de exemplo (CPF e CNPJ de teste).

const entrada = (codigo: string, nome: string, extra: Partial<EntradaPessoa> = {}): EntradaPessoa => ({
  codigo, nome, fantasia: '', tipo: 'J', documento: '', cidade: 'Estrela', uf: 'RS', telefone: '', cliente: true, fornecedor: false, transportador: false, ativo: true, ...extra,
});
const entradas = [
  entrada('7', 'Construtora Ômega', { fantasia: 'OMEGA', documento: '00000000000191' }),
  entrada('8', 'José da Silva', { tipo: 'F', documento: '52998224725', cidade: 'Chapecó', uf: 'SC' }),
  entrada('9', 'Gerdau Aços', { cliente: false, fornecedor: true }),
  entrada('10', 'Antiga Ltda', { ativo: false }),
];

test('Pessoas consulta: search by name, fantasy name or document (with or without punctuation); filters', () => {
  const f = (extra: object) => filtrarPessoas(entradas, { ...FILTROS_PESSOAS, ...extra }).map((p) => p.codigo);
  assert.deepEqual(f({}), ['7', '9', '8'], 'active ones, by name');
  assert.deepEqual(f({ busca: 'omega' }), ['7'], 'without accents, fantasy name too');
  assert.deepEqual(f({ busca: 'jose' }), ['8']);
  assert.deepEqual(f({ busca: '529.982' }), ['8'], 'CPF with punctuation');
  assert.deepEqual(f({ busca: '0001' }), ['7'], 'part of the CNPJ');
  assert.deepEqual(f({ busca: '12' }), [], 'two digits are not a document search');
  assert.deepEqual(f({ codigo: '9' }), ['9']);
  assert.deepEqual(f({ tipo: 'F' }), ['8']);
  assert.deepEqual(f({ papel: 'fornecedor' }), ['9']);
  assert.deepEqual(f({ uf: 'SC' }), ['8']);
  assert.deepEqual(f({ cidade: 'chapeco' }), ['8']);
  assert.deepEqual(f({ situacao: 'inativos' }), ['10']);
});

const cidades = new Map([['4928', { codigo: '4928', nome: 'Estrela', uf: 'RS' }]]);
const pessoa: PessoaErp = {
  codigo: '7', tipo: 'J', nome: 'Construtora Ômega', fantasia: 'OMEGA', documento: '00000000000191', inscricaoEstadual: 'ISENTO', inscricaoMunicipal: '',
  contribuinteICMS: '9', optanteSimples: '4', cnae: '4120-4/00', atividadeFiscal: '1', produtorRural: '', contribuinteCBSIBS: false, naoTransmitirNFe: true,
  cliente: true, fornecedor: true, transportador: false, cep: '95880000', endereco: 'Rua A', numero: '10', complemento: '', bairro: 'Centro', cidade: '4928', uf: 'RS',
  pontoReferencia: '', vendedor: '7', empresaPadrao: '1', observacao: 'linha 1\nlinha 2', ativo: true, dataCadastro: '2024-03-12', telefones: [], emails: [], veiculos: [],
};

test('Pessoas ficha: values in the ficha format and back to the same person for the Function', () => {
  const v = valoresDaPessoa(pessoa, cidades);
  assert.deepEqual([v[R.documento], v[R.cep], v[R.cidade], v[R.contribuinte], v[R.atividade], v[R.fornecedor], v[R.naoTransmitir]],
    ['00.000.000/0001-91', '95880-000', '4928 - Estrela', '9 - Não contribuinte', '1 - Consumidor Final', 'Sim', 'Sim']);
  const volta = pessoaDaFicha(v, 'J') as Record<string, unknown>;
  for (const campo of ['tipo', 'nome', 'fantasia', 'documento', 'inscricaoEstadual', 'contribuinteICMS', 'optanteSimples', 'cnae', 'atividadeFiscal', 'naoTransmitirNFe',
    'cliente', 'fornecedor', 'transportador', 'ativo', 'cep', 'endereco', 'numero', 'bairro', 'cidade', 'vendedor', 'empresaPadrao', 'observacao'] as const) {
    assert.deepEqual(volta[campo], pessoa[campo], campo);
  }
  for (const fora of ['uf', 'telefones', 'emails', 'veiculos', 'codigo']) assert.equal(fora in volta, false, fora);
});

test('Pessoas ficha: new person defaults and required fields', () => {
  const nova = valoresDaPessoa(null, cidades);
  assert.deepEqual([nova[R.ativo], nova[R.cliente]], ['Sim', 'Sim']);
  assert.equal(pessoaDaFicha(nova, 'F'), 'Informe o nome.');
  assert.equal(pessoaDaFicha({ ...nova, [R.nome]: 'Fulano' }, 'F'), 'Informe a cidade.');
  assert.equal((pessoaDaFicha({ ...nova, [R.nome]: 'Fulano', [R.cidade]: '4928 - Estrela', [R.documento]: '529.982.247-25' }, 'F') as Record<string, unknown>).documento, '52998224725');
});

test('Pessoas: RG and birth date go to the Function only when touched (empty clears); never for a legal entity; "informado" by the cipher', () => {
  const inicial = { rg: { texto: '', mexido: false, revelado: false }, nascimento: { texto: '', mexido: false, revelado: false } };
  assert.deepEqual(sensiveisDaFicha(inicial, 'F'), {});
  assert.deepEqual(sensiveisDaFicha({ ...inicial, rg: { texto: ' 12.345 ', mexido: true, revelado: false } }, 'F'), { rg: '12.345' });
  assert.deepEqual(sensiveisDaFicha({ ...inicial, nascimento: { texto: '', mexido: true, revelado: true } }, 'F'), { nascimento: '' }, 'emptied: clears');
  assert.deepEqual(sensiveisDaFicha({ ...inicial, rg: { texto: '1980', mexido: false, revelado: true } }, 'F'), {}, 'only revealed: not sent');
  assert.deepEqual(sensiveisDaFicha({ ...inicial, rg: { texto: '9', mexido: true, revelado: false } }, 'J'), {});
  assert.deepEqual(['cifra:v1:a:b', '', undefined, '12.345'].map(informado), [true, false, false, false]);
});

test('Pessoas: bank accounts sent without the fully empty rows and trimmed', () => {
  const contas = [{ ...CONTA_VAZIA }, { ...CONTA_VAZIA, chavePix: ' pix@ex.com ' }, { ...CONTA_VAZIA, ativo: false }];
  assert.deepEqual(contasDaFicha(contas), [{ ...CONTA_VAZIA, chavePix: 'pix@ex.com' }]);
});

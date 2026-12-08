// Empresas com dados reais (2026-12-08; The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md): a limpeza (tools/erp-elevor/limpezaEmpresas.ts)
// e as regras da tela (src/features/erp/empresas/empresasReal.ts). Dados inventados; o `decifrar` é falso (nenhuma chave aqui).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { empresasDoElevor } from '../tools/erp-elevor/limpezaEmpresas';
import {
  CAMPOS_EMPRESA, conferirEmpresaReal, empresaDaFicha, filtrarEmpresasReais, R, valoresDaEmpresa,
} from '../src/features/erp/empresas/empresasReal';

/** Uma linha da 360-empresas inventada, com colunas de credencial cifradas (valores falsos) que a limpeza não pode ler. */
const linha = (extra: Record<string, unknown>) => ({
  Cod: '1', TipoPessoa: true, Ativo: true, Descricao: ' empresa  teste ', AbreviaturaEmpresa: 'teste', RazaoSocial: 'EMPRESA TESTE LTDA',
  CNPJ: '11.222.333/0001-81', InscricaoEstadual: '0890000001', InscricaoMunicipal: '', CEP: '98300-000', CodCidades: '4928', Bairro: 'centro',
  Endereco: 'RUA A', EnderecoNr: 'SN', Telefone: '(55) 0000-0000', Email: 'Contato@Exemplo.com', Responsavel: '.', ResponsavelLegal: 'N',
  CPF: 'cifra:v1:cpf-responsavel', CPFContador: '', CNPJContador: '', CodCidadesContador: '0', DataValidadeCRCContador: null,
  TipoAmbienteNFE: '1', Serie: '01', TipoEmissaoNFe: '1', TipoAmbienteNFSE: '0', SerieNFSe: '', BloquearEmissaoNFeConjugada: true,
  CRT: '3', RegimeEspecialTributacao: '0', ISSQN: '4', IRRF: 1.2, AliquotaPISRetencao: 0.65, AliquotaPIS: '0', AliquotaSimplesNacional: '0',
  NFSeNaturezaOperacaoDescricao: 'Tributada  no município', ClassificacaoTributariaCBSIBS: '0', FusoHorario: '-03:00', FusoHorarioHorasVariacao: '0',
  CodMatriz: '0', CodEmpresasTransferencia: '0', CodBancosReferencia: '1', CodBancosChequesEmitidos: '0', CodContabilidadePlanos: '1',
  CodClientesConsumidorFinal: '1945', TipoComissao: '0', SequenciaRecibo: '15', BloquearEstoqueNegativo: '0', ContribuinteIPI: '0',
  SenhaCertificadoDigital: 'cifra:v1:nao-ler-1', CertificadoDigitalBytes: 'cifra:v1:nao-ler-2', PasswordNFSePrefeitura: 'cifra:v1:nao-ler-3',
  TokenSofit: 'cifra:v1:nao-ler-4', IND_OP_EXT_ECF: 'S', UltimoNSUConsultaNotasDestinadas: '7866',
  ...extra,
});
/** decifrar falso: anota o que recebeu e devolve um CPF de teste (válido) para o do responsável. */
function decifrarFalso() {
  const recebidos: unknown[] = [];
  return { recebidos, decifrar: (c: unknown) => { recebidos.push(c); return c === 'cifra:v1:cpf-responsavel' ? '529.982.247-25' : ''; } };
}

test('limpeza Empresas: os campos da ficha, todo em texto, sem credenciais; só CPF e CPFContador passam pelo decifrar', () => {
  const { recebidos, decifrar } = decifrarFalso();
  const [e, f] = empresasDoElevor([
    linha({ Cod: '2', CodMatriz: '1', CPF: '', Descricao: 'Filial', CNPJ: '11222333000262', CPFContador: 'cifra:v1:cpf-contador' }), linha({}),
  ], [{ Cod: '9', CodEmpresas: '2', CodNaturezaOperacao: '17' }, { Cod: '8', CodEmpresas: '2', CodNaturezaOperacao: '4' }, { Cod: '7', CodEmpresas: '1', CodNaturezaOperacao: '10' }], decifrar);
  assert.deepEqual(recebidos.sort(), ['cifra:v1:cpf-contador', 'cifra:v1:cpf-responsavel']);
  assert.deepEqual(Object.keys(e).sort(), Object.keys(CAMPOS_EMPRESA).sort());
  assert.ok(Object.values(e).every((v) => typeof v === 'string'));
  assert.ok(![...Object.values(e), ...Object.values(f)].some((v) => v.includes('nao-ler') || v.startsWith('cifra:')));
  assert.equal(e.codigo, '1');
  assert.equal(e.tipo, 'J');
  assert.equal(e.descricao, 'EMPRESA TESTE');
  assert.equal(e.abreviatura, 'TESTE');
  assert.equal(e.cnpj, '11222333000181');
  assert.equal(e.cep, '98300000');
  assert.equal(e.email, 'contato@exemplo.com');
  assert.equal(e.responsavel, '', 'o "." do Elevor vira vazio');
  assert.equal(e.responsavelLegal, '');
  assert.equal(e.cpfResponsavel, '52998224725');
  assert.equal(e.cidade, '4928');
  assert.equal(e.cidadeContador, '');
  assert.equal(e.aliquotaISSQN, '4');
  assert.equal(e.aliquotaIRRF, '1.2');
  assert.equal(e.aliquotaPISRetencao, '0.65');
  assert.equal(e.aliquotaPIS, '');
  assert.equal(e.classificacaoCBSIBS, '');
  assert.equal(e.horasVariacao, '');
  assert.equal(e.regimeEspecial, '');
  assert.equal(e.tipoComissao, '0', 'escolha do Elevor: o 0 fica');
  assert.equal(e.ambienteNFSe, '0');
  assert.equal(e.bloquearNFeConjugada, '1');
  assert.equal(e.bloquearEstoqueNegativo, '');
  assert.equal(e.naturezaDentroDescricao, 'Tributada no município', 'como veio, sem maiúsculas');
  assert.equal(e.naturezasBloqueadas, '10');
  assert.equal(f.naturezasBloqueadas, '4,17');
  assert.equal(f.matriz, '1');
  assert.equal(f.cpfResponsavel, '');
  assert.equal(e.codigoBmaPonto, '');
});

test('limpeza Empresas: os problemas param a limpeza', () => {
  const { decifrar } = decifrarFalso();
  assert.throws(() => empresasDoElevor([linha({}), linha({})], [], decifrar), /Cod repetido/);
  assert.throws(() => empresasDoElevor([linha({ Descricao: ' ' })], [], decifrar), /sem Descrição/);
  assert.throws(() => empresasDoElevor([linha({ CNPJ: '123' })], [], decifrar), /CNPJ/);
  assert.throws(() => empresasDoElevor([linha({ CodMatriz: '7' })], [], decifrar), /empresa 7/);
  assert.throws(() => empresasDoElevor([linha({})], [{ CodEmpresas: '5', CodNaturezaOperacao: '1' }], decifrar), /empresa 5/);
  assert.throws(() => empresasDoElevor([linha({})], [], () => '123'), /fora de 11 números/);
  assert.equal(empresasDoElevor([linha({ CodMatriz: '1' })], [], decifrar)[0].matriz, '', 'a matriz de si mesma vira vazio');
});

test('Empresas na tela: ida e volta da ficha sem perder campo; padrões da nova; conferência do Gravar', () => {
  const { decifrar } = decifrarFalso();
  const itens = empresasDoElevor([linha({}), linha({ Cod: '2', CodMatriz: '1', CNPJ: '11222333000262', Descricao: 'Filial', TipoPessoa: true })], [], decifrar);
  const cidades = new Map([['4928', { codigo: '4928', nome: 'Frederico Westphalen', uf: 'RS' }]]);
  for (const i of itens) assert.deepEqual(empresaDaFicha(valoresDaEmpresa(i, cidades)), i);
  const v = valoresDaEmpresa(itens[0], cidades);
  assert.equal(v[R.cnpj], '11.222.333/0001-81');
  assert.equal(v[R.cidade], '4928 - Frederico Westphalen');
  assert.equal(v[R.aliquotaIRRF], '1,2');
  assert.equal(v[R.ambienteNFe], 'Produção');
  assert.equal(v[R.responsavelLegal], 'Não');
  assert.equal(v[R.regimeTributario], 'Regime Normal');
  const nova = valoresDaEmpresa(null, cidades);
  assert.equal(nova[R.tipo], 'Jurídica');
  assert.equal(nova[R.ativo], 'Sim');
  assert.equal(nova[R.fusoHorario], '-03:00 (Normal)');
  const lida = empresaDaFicha({ ...nova, [R.descricao]: 'Nova', [R.aliquotaSimples]: '3,657', [R.valorIRDispensado]: '1.234,50', [R.naturezasBloqueadas]: '1; 4 17' });
  assert.equal(lida.codigo, '');
  assert.equal(lida.aliquotaSimples, '3.657');
  assert.equal(lida.valorIRDispensado, '1234.50');
  assert.equal(lida.naturezasBloqueadas, '1,4,17');
  assert.equal(conferirEmpresaReal(lida, itens), '');
  for (const [mudar, erro] of [
    [{ tipo: '' }, /Tipo/], [{ descricao: '' }, /Descrição/], [{ cnpj: '11222333000182' }, /CNPJ inválido/], [{ cnpj: itens[0].cnpj }, /já é da empresa 1/],
    [{ tipo: 'F', cnpj: '11222333000181' }, /CPF inválido/], [{ cpfContador: '12345678900' }, /CPF do Contador/], [{ cep: '983' }, /CEP/],
    [{ email: 'sem-arroba' }, /e-mail/], [{ aliquotaISSQN: '150' }, /porcentagem/], [{ bancoReferencia: 'A1' }, /código/],
    [{ matriz: '9' }, /não existe a empresa 9/], [{ codigo: '3', matriz: '3' }, /própria empresa/], [{ ufST: 'R' }, /sigla/],
  ] as Array<[Record<string, string>, RegExp]>) assert.match(conferirEmpresaReal({ ...lida, ...mudar }, itens), erro);
});

test('Empresas na consulta: pesquisa no nome, razão social, abreviatura ou CNPJ; Tipo e Situação; pelo código', () => {
  const itens = [
    { codigo: '3', descricao: 'ARTEBASE CONSTRUTORA', razaoSocial: 'ARTEBASE CONSTRUTORA LTDA', abreviatura: 'ARTEBASE', cnpj: '11222333000262', tipo: 'J', ativo: '1' },
    { codigo: '1', descricao: 'LEDUR PRÉ', razaoSocial: 'LEDUR', abreviatura: 'LEDUR', cnpj: '11222333000181', tipo: 'J', ativo: '' },
    { codigo: '2', descricao: 'OUTRA', razaoSocial: 'OUTRA', abreviatura: '', cnpj: '52998224725', tipo: 'F', ativo: '1' },
  ];
  const f = (texto: string, tipo: '' | 'F' | 'J' = '', situacao: '' | 'sim' | 'nao' = '') => filtrarEmpresasReais(itens, { texto, tipo, situacao }).map((e) => e.codigo);
  assert.deepEqual(f(''), ['1', '2', '3']);
  assert.deepEqual(f('ledur pre'), ['1']);
  assert.deepEqual(f('11.222.333/0001-81'), ['1']);
  assert.deepEqual(f('', 'F'), ['2']);
  assert.deepEqual(f('', '', 'sim'), ['2', '3']);
  assert.deepEqual(f('', '', 'nao'), ['1']);
});

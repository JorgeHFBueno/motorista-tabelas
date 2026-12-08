import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  centrosCustoDoElevor, situacoesTituloDoElevor, subcentrosDoElevor, textoDeCodigos, tiposDocumentoDoElevor,
} from '../tools/erp-elevor/limpezaFinanceiroCentros';
import {
  centrosDoSubcentro, codigoSituacaoCentro, conferirAbreviaturaTipo, conferirTipoSituacao, filtrarCentrosReais, filtrarSituacoesReais,
  filtrarTiposReais, rotuloSituacaoCentro, rotuloTipoDocumentoReal, textoDosVinculos, vinculosDoCentro,
} from '../src/features/erp/financeiro/cadastrosFinanceiroReal';

const centros360 = [
  { cod: '4', Descricao: 'OBRAS', Situacao: '0', CentroCustoIntegracao: null, DataUltimaAlteracao: '2025-12-04T11:28:03.000' },
  { cod: '1', Descricao: ' geral ', Situacao: 0, CentroCustoIntegracao: null },
  { cod: '6', Descricao: 'VEICULOS', Situacao: '0' },
];
const subcentros360 = [
  { Cod: '42', Descricao: 'CAMINHÃO  MUNCK', Situacao: '0', CodAgroEmpreendimentos: null },
  { Cod: '10', Descricao: 'Obra Centro', Situacao: '1' },
  { Cod: '7', Descricao: 'RESIDENCIAL', Situacao: '0' },
];
const vinculos360 = [
  { Cod: '1', CodCentrosCusto: '4', CodSubCentrosCusto: '10', Situacao: '1' },
  { Cod: '2', CodCentrosCusto: '4', CodSubCentrosCusto: '7', Situacao: '0' },
  { Cod: '3', CodCentrosCusto: '6', CodSubCentrosCusto: '42', Situacao: '1' },
  { Cod: '4', CodCentrosCusto: '4', CodSubCentrosCusto: '42', Situacao: '0' },
];

test('Sub Centros: codigo, descricao (maiúsculas, sem espaço repetido) e a Situação do Elevor, pelo código', () => {
  assert.deepEqual(subcentrosDoElevor(subcentros360), [
    { codigo: '7', descricao: 'RESIDENCIAL', situacao: '0' },
    { codigo: '10', descricao: 'OBRA CENTRO', situacao: '1' },
    { codigo: '42', descricao: 'CAMINHÃO MUNCK', situacao: '0' },
  ]);
  assert.throws(() => subcentrosDoElevor([...subcentros360, { Cod: '7', Descricao: 'X', Situacao: '0' }]), /Cod repetido/);
  assert.throws(() => subcentrosDoElevor([{ Cod: '1', Descricao: 'X', Situacao: '3' }]), /Situação 3/);
  assert.throws(() => subcentrosDoElevor([{ Cod: '1', Descricao: '  ', Situacao: '0' }]), /sem descrição/);
});

test('Centros: o cod minúsculo do Elevor e o vínculo com os subcentros em duas listas (ativos e desativados no centro)', () => {
  const itens = centrosCustoDoElevor(centros360, vinculos360, subcentros360);
  assert.deepEqual(itens, [
    { codigo: '1', descricao: 'GERAL', situacao: '0', subcentros: '', subcentrosDesativados: '' },
    { codigo: '4', descricao: 'OBRAS', situacao: '0', subcentros: '7,42', subcentrosDesativados: '10' },
    { codigo: '6', descricao: 'VEICULOS', situacao: '0', subcentros: '', subcentrosDesativados: '42' },
  ]);
  assert.equal(textoDeCodigos(['100', '9', '42']), '9,42,100');
});

test('Centros: vínculo quebrado, repetido ou com situação desconhecida para a conversão', () => {
  assert.throws(() => centrosCustoDoElevor(centros360, [{ CodCentrosCusto: '9', CodSubCentrosCusto: '7', Situacao: '0' }]), /centro 9, que não existe/);
  assert.throws(() => centrosCustoDoElevor(centros360, [{ CodCentrosCusto: '4', CodSubCentrosCusto: '99', Situacao: '0' }], subcentros360), /subcentro 99, que não existe/);
  assert.throws(() => centrosCustoDoElevor(centros360, [vinculos360[1], { ...vinculos360[1], Situacao: '1' }]), /repetido no centro 4/);
  assert.throws(() => centrosCustoDoElevor(centros360, [{ CodCentrosCusto: '4', CodSubCentrosCusto: '7', Situacao: '2' }]), /Situação 2/);
  // Sem a lista de subcentros, o vínculo só confere o centro.
  assert.equal(centrosCustoDoElevor(centros360, [{ CodCentrosCusto: '4', CodSubCentrosCusto: '99', Situacao: '0' }])[1].subcentros, '99');
});

test('Situações de Títulos: tipo especial do Elevor (0, 97, 98, 99), cada especial numa situação só; ativo vira 1 ou vazio', () => {
  const linhas = [
    { Cod: '2', Descricao: 'Crédito/Adiantamento', Abreviatura: 'CD', Tipo: '99', Ativo: true, NaoConsiderarLimiteCredito: false, CodPlanoContasTitulosDescontados: null },
    { Cod: '1', Descricao: 'Título Normal', Abreviatura: 'TN', Tipo: '0', Ativo: true },
    { Cod: '5', Descricao: 'Recompra de títulos', Abreviatura: 'rt', Tipo: '0', Ativo: false },
  ];
  assert.deepEqual(situacoesTituloDoElevor(linhas), [
    { codigo: '1', descricao: 'TÍTULO NORMAL', abreviatura: 'TN', tipo: '0', ativo: '1' },
    { codigo: '2', descricao: 'CRÉDITO/ADIANTAMENTO', abreviatura: 'CD', tipo: '99', ativo: '1' },
    { codigo: '5', descricao: 'RECOMPRA DE TÍTULOS', abreviatura: 'RT', tipo: '0', ativo: '' },
  ]);
  assert.throws(() => situacoesTituloDoElevor([...linhas, { Cod: '6', Descricao: 'Outra', Abreviatura: 'O', Tipo: '99', Ativo: true }]), /Tipo 99 em 2 e 6/);
  assert.throws(() => situacoesTituloDoElevor([{ Cod: '1', Descricao: 'X', Abreviatura: 'X', Tipo: '50', Ativo: true }]), /Tipo 50/);
  assert.throws(() => situacoesTituloDoElevor([{ Cod: '1', Descricao: 'X', Abreviatura: 'ABCDEFG', Tipo: '0', Ativo: true }]), /mais de 6/);
});

const tipo360 = (cod: string, tipo: string, abrev: string, extra: Record<string, unknown> = {}) => {
  const l: Record<string, unknown> = {
    Cod: cod, TipoLancamento: tipo, Abreviatura: abrev, Descricao: 'Compra de  Mercadorias', Ativo: true,
    CodPlanoContas1CP: '251', CodHistoricos1CP: '1', NaoGerarContabilidadeApropriacaoTitulo: false, NaoGerarContabilidadeRecebimentoPagamentoTitulo: true,
    CodFinanceiroTipoDocumentosAdiantamento: '0', CodTipoDocumentoLivroCaixaDigitalProdutorRural: '0', SemDesembolso: null,
  };
  for (let n = 1; n <= 11; n++) Object.assign(l, { [`CodPlanoContas${n}`]: '0', [`CodHistoricos${n}`]: '0', [`Tipo${n}`]: '' });
  return { ...l, ...extra };
};

test('Tipos de Documentos: os 11 valores contábeis (0 = vazio), o 1CP, as marcas e o tipo para adiantamento', () => {
  const [com] = tiposDocumentoDoElevor([tipo360('20', 'P', 'COM', { CodPlanoContas1: '116', CodHistoricos1: '1', Tipo1: 'D', CodPlanoContas9: '251', CodHistoricos9: '12', Tipo9: 'd' })]);
  assert.equal(Object.keys(com).length, 5 + 33 + 2 + 3);
  assert.equal(com.descricao, 'COMPRA DE MERCADORIAS');
  assert.deepEqual([com.conta1, com.historico1, com.dc1], ['116', '1', 'D']);
  assert.deepEqual([com.conta9, com.historico9, com.dc9], ['251', '12', 'D']);
  assert.deepEqual([com.conta2, com.historico2, com.dc2], ['', '', '']);
  assert.deepEqual([com.conta1CP, com.historico1CP, com.ativo, com.naoGerarApropriacao, com.naoGerarBaixa, com.tipoAdiantamento], ['251', '1', '1', '', '1', '']);
  assert.ok(Object.values(com).every((v) => typeof v === 'string'));

  const ligados = tiposDocumentoDoElevor([tipo360('23', 'R', 'ADF'), tipo360('20', 'P', 'COM', { CodFinanceiroTipoDocumentosAdiantamento: '23' })]);
  assert.deepEqual(ligados.map((t) => [t.codigo, t.tipoAdiantamento]), [['20', '23'], ['23', '']]);
  assert.throws(() => tiposDocumentoDoElevor([tipo360('20', 'P', 'COM', { CodFinanceiroTipoDocumentosAdiantamento: '99' })]), /adiantamento 99, que não existe/);
  assert.throws(() => tiposDocumentoDoElevor([tipo360('20', 'X', 'COM')]), /TipoLancamento X/);
  assert.throws(() => tiposDocumentoDoElevor([tipo360('20', 'P', 'COM'), tipo360('21', 'P', 'com')]), /abreviatura COM em 20 e 21/);
  assert.equal(tiposDocumentoDoElevor([tipo360('20', 'P', 'BOL'), tipo360('21', 'R', 'BOL')]).length, 2);
  assert.throws(() => tiposDocumentoDoElevor([tipo360('20', 'P', 'COM', { Tipo3: 'X' })]), /dc3 X/);
});

test('Telas: a Situação do centro pelo rótulo e o filtro de centros e subcentros (ativo é só a Situação 0)', () => {
  assert.equal(rotuloSituacaoCentro('1'), 'Desativar apenas para novos lançamentos');
  assert.equal(codigoSituacaoCentro('Desativar para novos lançamentos e relatórios'), '2');
  assert.equal(codigoSituacaoCentro('Outra'), '');
  const subs = subcentrosDoElevor(subcentros360);
  const centros = centrosCustoDoElevor(centros360, vinculos360, subcentros360);
  assert.deepEqual(filtrarCentrosReais(subs, '', 'sim').map((s) => s.codigo), ['7', '42']);
  assert.deepEqual(filtrarCentrosReais(subs, '', 'nao').map((s) => s.codigo), ['10']);
  assert.deepEqual(filtrarCentrosReais(subs, 'caminhao', '').map((s) => s.codigo), ['42']);
  assert.deepEqual(filtrarCentrosReais(subs, '10', '').map((s) => s.codigo), ['10']);
  assert.deepEqual(filtrarCentrosReais(subs, '', '', centros[2]).map((s) => s.codigo), ['42']);
});

test('Telas: o vínculo do centro vai e volta da ficha, e a ficha do subcentro mostra os centros dele', () => {
  const centros = centrosCustoDoElevor(centros360, vinculos360, subcentros360);
  const vinculos = vinculosDoCentro(centros[1]);
  assert.deepEqual(vinculos, [{ codigo: '7', ativo: true }, { codigo: '10', ativo: false }, { codigo: '42', ativo: true }]);
  assert.deepEqual(textoDosVinculos(vinculos), { subcentros: '7,42', subcentrosDesativados: '10' });
  assert.deepEqual(textoDosVinculos([...vinculos, { codigo: '3', ativo: false }]), { subcentros: '7,42', subcentrosDesativados: '3,10' });
  assert.deepEqual(vinculosDoCentro(null), []);
  assert.deepEqual(centrosDoSubcentro(centros, '42').map((c) => [c.centro.codigo, c.ativo]), [['4', true], ['6', false]]);
  assert.deepEqual(centrosDoSubcentro(centros, '99'), []);
});

test('Telas: filtros e conferências de Situações e Tipos de Documentos', () => {
  const situacoes = [
    { codigo: '2', descricao: 'CRÉDITO/ADIANTAMENTO', abreviatura: 'CD', tipo: '99', ativo: '1' },
    { codigo: '1', descricao: 'TÍTULO NORMAL', abreviatura: 'TN', tipo: '0', ativo: '1' },
  ];
  assert.deepEqual(filtrarSituacoesReais(situacoes, '').map((s) => s.codigo), ['1', '2']);
  assert.deepEqual(filtrarSituacoesReais(situacoes, 'credito').map((s) => s.codigo), ['2']);
  assert.deepEqual(filtrarSituacoesReais(situacoes, 'tn').map((s) => s.codigo), ['1']);
  assert.match(conferirTipoSituacao(situacoes, '7', '99'), /já é da situação 2/);
  assert.equal(conferirTipoSituacao(situacoes, '2', '99'), '');
  assert.equal(conferirTipoSituacao(situacoes, '7', '0'), '');

  const tipos = [
    { codigo: '22', tipo: 'R', abreviatura: 'VEN', descricao: 'VENDA DE MERCADORIAS' },
    { codigo: '20', tipo: 'P', abreviatura: 'COM', descricao: 'COMPRA DE MERCADORIAS' },
  ];
  assert.deepEqual(filtrarTiposReais(tipos, 'P', '').map((t) => t.codigo), ['20']);
  assert.deepEqual(filtrarTiposReais(tipos, 'R', 'venda').map((t) => t.codigo), ['22']);
  assert.deepEqual(filtrarTiposReais(tipos, 'R', 'com'), []);
  assert.match(conferirAbreviaturaTipo(tipos, '', 'P', ' com '), /já é do tipo de documento 20/);
  assert.equal(conferirAbreviaturaTipo(tipos, '20', 'P', 'COM'), '');
  assert.equal(conferirAbreviaturaTipo(tipos, '', 'R', 'COM'), '');
  assert.equal(rotuloTipoDocumentoReal(tipos[1]), '20 - COMPRA DE MERCADORIAS - COM');
});

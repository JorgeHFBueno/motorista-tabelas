import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  caberNoDocumento, camposDoDocumento, cifrar, decifrar, ehSensivel, idDoDocumento, lerChave, medirColunas, nomeColecao, novaChave, valorRest,
} from '../tools/erp-elevor/bruto360';
import { FAMILIAS_GRUPO, LIMPEZAS, MARCAS_UNIFICADAS, gruposDoElevor, mapaDeMarcas, marcasDoElevor, unidadesDoElevor } from '../tools/erp-elevor/limpeza';
import { codigoComDigito, digitoVerificador, itemLC116, textoDoHtml } from '../tools/erp-elevor/limpezaProdutos';
import { cidadesDoElevor, cnpjValido, cpfValido, emailsDe, nascimentoLimpo, pessoasDoElevor, rgLimpo, soFuncionario, telefonesDe } from '../tools/erp-elevor/limpezaPessoas';
import { conferirFinanceiro, consertarTexto, dataCorrigida, financeiroDoElevor, regrasConciliacaoDoElevor, type FontesFinanceiro } from '../tools/erp-elevor/limpezaFinanceiro';
import { camposDe, dataBr, freteNFe, kardexDoElevor, semPrefixo, sentidoNota } from '../tools/erp-elevor/limpezaComercial';
import { conferirProducao, producaoDoElevor, statusProducaoDoElevor } from '../tools/erp-elevor/limpezaProducao';
import configuracao from '../tools/erp-elevor/tabelas-360.json';

test('360-*: collection names drop TAB_ and go to lowercase with hyphens', () => {
  assert.equal(nomeColecao('TAB_Clientes'), '360-clientes');
  assert.equal(nomeColecao('TAB_ProdutosFormulacoesComponentes'), '360-produtos-formulacoes-componentes');
  assert.equal(nomeColecao('TAB_ICMFora'), '360-icm-fora');
  assert.equal(nomeColecao('TAB_ProdutosICMSSTRetidoAnteriormente'), '360-produtos-icmsst-retido-anteriormente');
  const nomes = configuracao.tabelas.map((t) => nomeColecao(t.tabela));
  assert.equal(new Set(nomes).size, nomes.length);
  assert.ok(nomes.every((n) => /^360-[a-z0-9-]+$/.test(n)));
});

test('360-*: document id is Cod (any case), else the Cod* columns joined, else null', () => {
  assert.equal(idDoDocumento({ Cod: 1021, Descricao: 'X' }), '1021');
  assert.equal(idDoDocumento({ cod: 7, Descricao: 'X' }), '7');
  assert.equal(idDoDocumento({ CodClientes: 5, CodClientesGrupoEconomico: null, ValorLimiteCredito: 0 }), '5_');
  assert.equal(idDoDocumento({ Sigla: 'UN', Descricao: 'Unidade' }), null);
  assert.equal(idDoDocumento({ Cod: null }), null);
  assert.equal(idDoDocumento({ Cod: 'A/B' }), 'A-B');
});

test('360-*: sensitive columns are encrypted with AES-256-GCM and decrypt back; the rest goes as is', () => {
  const chave = lerChave(novaChave());
  const a = cifrar('123.456.789-09', chave)!;
  const b = cifrar('123.456.789-09', chave)!;
  assert.ok(a.startsWith('cifra:v1:'));
  assert.notEqual(a, b);
  assert.equal(decifrar(a, chave), '123.456.789-09');
  assert.equal(cifrar(null, chave), null);
  assert.throws(() => decifrar(a, lerChave(novaChave())));
  assert.throws(() => lerChave('curta'));

  const cfg = { tabela: 'TAB_Clientes', cifrar: ['CPF', 'SenhaCertificadoDigital'] };
  assert.equal(ehSensivel(cfg, 'CPF'), true);
  assert.equal(ehSensivel(cfg, 'Descricao'), false);
  const campos = camposDoDocumento({ Cod: 1, Descricao: 'Maria', CPF: '11144477735', SenhaCertificadoDigital: null, Ativo: true, Limite: 1500.5 }, cfg, chave);
  assert.deepEqual(campos.Descricao, { stringValue: 'Maria' });
  assert.deepEqual(campos.Ativo, { booleanValue: true });
  assert.deepEqual(campos.Limite, { doubleValue: 1500.5 });
  assert.deepEqual(campos.Cod, { integerValue: '1' });
  assert.deepEqual(campos.SenhaCertificadoDigital, { nullValue: null });
  const cpf = (campos.CPF as { stringValue: string }).stringValue;
  assert.ok(cpf.startsWith('cifra:v1:') && !cpf.includes('11144477735'));
  assert.equal(decifrar(cpf, chave), '11144477735');

  const func = { tabela: 'TAB_Funcionarios', claras: ['Cod', 'Descricao'] };
  assert.equal(ehSensivel(func, 'Descricao'), false);
  assert.equal(ehSensivel(func, 'CPF'), true);
  assert.equal(ehSensivel(func, 'QualquerOutra'), true);
});

test('360-*: a row over the document limit gets its biggest text column emptied until it fits', () => {
  const pequena = { Cod: 1, Descricao: 'Bloco', Texto: '<p>ok</p>' };
  assert.deepEqual(caberNoDocumento(pequena), { linha: pequena, esvaziadas: [] });
  const grande = { Cod: 37303, Descricao: 'Laje', Texto: `<img src="data:image/png;base64,${'A'.repeat(1_200_000)}">`, Obs: 'B'.repeat(10) };
  const r = caberNoDocumento(grande);
  assert.deepEqual(r.esvaziadas, ['Texto']);
  assert.equal(r.linha.Texto, null);
  assert.equal(r.linha.Descricao, 'Laje');
  assert.equal(r.linha.Obs, grande.Obs);
  assert.ok(grande.Texto.length > 1_000_000, 'the input row is not changed');
  assert.deepEqual(caberNoDocumento({ Cod: 2, A: 'x'.repeat(60), B: 'y'.repeat(50) }, 60).esvaziadas, ['A', 'B']);
});

test('360-*: column measure for the cleanup fichas counts filled and non-zero, and shows values only of plain code columns', () => {
  const linhas = [
    { Cod: 1, Tipo: 'S', Situacao: 0, NomeCliente: 'A', CNPJCPFCliente: 'x', Obs: '' },
    { Cod: 2, Tipo: 'E', Situacao: 1, NomeCliente: 'B', CNPJCPFCliente: null, Obs: null },
    { Cod: 3, Tipo: 'S', Situacao: 1, NomeCliente: 'C', CNPJCPFCliente: 'y', Obs: '  ' },
  ];
  const m = Object.fromEntries(medirColunas(linhas, { tabela: 'TAB_Notas', cifrar: ['CNPJCPFCliente'] }).map((c) => [c.coluna, c]));
  assert.deepEqual(m.Tipo, { coluna: 'Tipo', preenchidas: 3, naoZero: 3, valores: [['S', 2], ['E', 1]] });
  assert.deepEqual(m.Situacao, { coluna: 'Situacao', preenchidas: 3, naoZero: 2, valores: [['1', 2], ['0', 1]] });
  assert.equal(m.NomeCliente.valores, null, 'names never show');
  assert.deepEqual(m.CNPJCPFCliente, { coluna: 'CNPJCPFCliente', preenchidas: 2, naoZero: 2, valores: null });
  assert.equal(m.Obs.preenchidas, 0, 'blank text is empty');
  const muitos = Array.from({ length: 13 }, (_, i) => ({ Cod: i, Serie: String(i) }));
  assert.equal(medirColunas(muitos, { tabela: 'T' }).find((c) => c.coluna === 'Serie')!.valores, null, 'over 12 distinct values');
});

test('360-*: REST values keep the type (big or decimal numbers go as double)', () => {
  assert.deepEqual(valorRest(null), { nullValue: null });
  assert.deepEqual(valorRest(3), { integerValue: '3' });
  assert.deepEqual(valorRest(2 ** 60), { doubleValue: 2 ** 60 });
  assert.deepEqual(valorRest('2026-03-18T10:00:00.000'), { stringValue: '2026-03-18T10:00:00.000' });
});

test('limpeza Unidades: sigla and description only, sorted, with the approved description fixes; Cod is dropped', () => {
  const itens = unidadesDoElevor([
    { Cod: 3, Sigla: 'PC', Descricao: 'PECA' },
    { Cod: 1, Sigla: 'UN', Descricao: 'UNIDADE' },
    { Cod: 2, Sigla: 'MT', Descricao: 'METROS' },
    { Cod: 4, Sigla: 'kg', Descricao: 'QUILO' },
    { Cod: 17, Sigla: 'CM2', Descricao: 'CENTIMETRO QUADRADO' },
    { Cod: 12, Sigla: 'GL', Descricao: ' galão ' },
  ]);
  assert.deepEqual(itens, [
    { sigla: 'CM2', descricao: 'CENTÍMETRO QUADRADO' }, { sigla: 'GL', descricao: 'GALÃO' }, { sigla: 'KG', descricao: 'QUILOGRAMA' },
    { sigla: 'MT', descricao: 'METRO' }, { sigla: 'PC', descricao: 'PEÇA' }, { sigla: 'UN', descricao: 'UNIDADE' },
  ]);
  assert.throws(() => unidadesDoElevor([{ Cod: 1, Sigla: 'UN' }, { Cod: 2, Sigla: 'un' }]), /repetida \(UN\)/);
  assert.throws(() => unidadesDoElevor([{ Cod: 1, Sigla: null }]), /sem Sigla/);
  assert.deepEqual(LIMPEZAS.unidades.converter({ linhas: [{ Cod: 1, Sigla: 'UN', Descricao: 'UNIDADE' }] }), { 'erp-catalogos/unidades': { itens: [{ sigla: 'UN', descricao: 'UNIDADE' }] } });
  assert.equal(LIMPEZAS.unidades.origens.linhas, '360-produtos-unidades');
});

test('limpeza Marcas: names only, uppercase and sorted, without the unified ones; products map by name', () => {
  const linhas = [
    { Cod: 25, Descricao: 'TRAMONTINA', CodigoMagaZord: null }, { Cod: 17, Descricao: 'TRAMONTINI', CodigoMagaZord: null },
    { Cod: 237, Descricao: 'BERWANGER' }, { Cod: 123, Descricao: 'BEWANGER' }, { Cod: 42, Descricao: 'NOBRE TINTAS' },
    { Cod: 178, Descricao: 'NOBRE' }, { Cod: 170, Descricao: 'TURBO FILTROS' }, { Cod: 18, Descricao: 'TURBO' },
    { Cod: 230, Descricao: 'MULT' }, { Cod: 297, Descricao: 'MULTI' }, { Cod: 279, Descricao: ' faber  castell ' }, { Cod: 1, Descricao: 'LEDUR PRÉ-FABRICADOS' },
  ];
  assert.deepEqual(marcasDoElevor(linhas).map((m) => m.descricao),
    ['BERWANGER', 'FABER CASTELL', 'LEDUR PRÉ-FABRICADOS', 'MULT', 'NOBRE TINTAS', 'TRAMONTINA', 'TURBO FILTROS']);
  const mapa = mapaDeMarcas(linhas);
  assert.equal(mapa.get('17'), 'TRAMONTINA');
  assert.equal(mapa.get('123'), 'BERWANGER');
  assert.equal(mapa.get('297'), 'MULT');
  assert.equal(mapa.get('279'), 'FABER CASTELL');
  assert.equal(mapa.has('0'), false);
  assert.equal(Object.keys(MARCAS_UNIFICADAS).length, 5);
  assert.throws(() => marcasDoElevor(linhas.filter((l) => l.Cod !== 25)), /unificação 17 → 25/);
  assert.throws(() => marcasDoElevor([...linhas, { Cod: 400, Descricao: 'Bosch' }, { Cod: 401, Descricao: 'BOSCH' }]), /repetido \(BOSCH\)/);
  assert.deepEqual(Object.keys(LIMPEZAS.marcas.converter({ linhas })), ['erp-catalogos/marcas']);
});

test('limpeza Grupos: the tree by Elevor code, corrected names, empty parent at the top; broken trees fail', () => {
  const linhas = [
    { Cod: 16, Descricao: 'VEICULOS', CodGrupoPai: '0', Familia: '07', Nivel: '0016', Margem: '0' },
    { Cod: 45, Descricao: 'PEÇAS', CodGrupoPai: '16', Familia: '07', Nivel: '0016.0045' },
    { Cod: 42, Descricao: 'MAQUINÁRIO', CodGrupoPai: 0, Familia: '7' },
    { Cod: 43, Descricao: ' Peças ', CodGrupoPai: '42', Familia: '07' },
    { Cod: 18, Descricao: 'FILTROS', CodGrupoPai: '16', Familia: '07' },
    { Cod: 24, Descricao: 'AR GABINE', CodGrupoPai: '18', Familia: '07' },
    { Cod: 6, Descricao: 'PRE FABRICADOS', CodGrupoPai: '0', Familia: '04' },
    { Cod: 11, Descricao: 'Vigas', CodGrupoPai: '6', Familia: '00' },
  ];
  assert.deepEqual(gruposDoElevor(linhas), [
    { codigo: '6', descricao: 'PRÉ-FABRICADOS', pai: '', familia: '04' },
    { codigo: '11', descricao: 'VIGAS', pai: '6', familia: '00' },
    { codigo: '16', descricao: 'VEÍCULOS', pai: '', familia: '07' },
    { codigo: '18', descricao: 'FILTROS', pai: '16', familia: '07' },
    { codigo: '24', descricao: 'AR CABINE', pai: '18', familia: '07' },
    { codigo: '42', descricao: 'MAQUINÁRIO', pai: '', familia: '07' },
    { codigo: '43', descricao: 'PEÇAS', pai: '42', familia: '07' },
    { codigo: '45', descricao: 'PEÇAS', pai: '16', familia: '07' },
  ]);
  assert.throws(() => gruposDoElevor([...linhas, { Cod: 60, Descricao: 'pecas', CodGrupoPai: '16', Familia: '07' }]), /PEÇAS repetido no mesmo pai \(45 e 60\)/);
  assert.throws(() => gruposDoElevor([...linhas, { Cod: 61, Descricao: 'X', CodGrupoPai: '99', Familia: '07' }]), /pai 99, que não existe/);
  assert.throws(() => gruposDoElevor([{ Cod: 1, Descricao: 'A', CodGrupoPai: '2', Familia: '07' }, { Cod: 2, Descricao: 'B', CodGrupoPai: '1', Familia: '07' }]), /pai de si mesmo/);
  assert.throws(() => gruposDoElevor([{ Cod: 1, Descricao: 'A', CodGrupoPai: '0', Familia: '55' }]), /Família 55/);
  assert.equal(FAMILIAS_GRUPO.length, 12);
  assert.deepEqual(Object.keys(LIMPEZAS['grupos-produtos'].converter({ linhas })), ['erp-catalogos/grupos-produtos']);
});

test('limpeza Produtos: the product document, its lists, the compact index by code and the counter', () => {
  const marcas = [{ Cod: 25, Descricao: 'TRAMONTINA' }, { Cod: 17, Descricao: 'TRAMONTINI' }, { Cod: 237, Descricao: 'BERWANGER' }, { Cod: 123, Descricao: 'BEWANGER' },
      { Cod: 42, Descricao: 'NOBRE TINTAS' }, { Cod: 178, Descricao: 'NOBRE' }, { Cod: 170, Descricao: 'TURBO FILTROS' }, { Cod: 18, Descricao: 'TURBO' },
      { Cod: 230, Descricao: 'MULT' }, { Cod: 297, Descricao: 'MULTI' }];
  const docs = LIMPEZAS.produtos.converter({
    grupos: [{ Cod: 6, CodGrupoPai: '0' }, { Cod: 10, CodGrupoPai: '6' }, { Cod: 3, CodGrupoPai: 0 }, { Cod: 8, CodGrupoPai: '3' }, { Cod: 14, CodGrupoPai: '0' }, { Cod: 2, CodGrupoPai: '0' }],
    marcas,
    produtos: [
      { Cod: 10589, Descricao: ' Pilar  P01 ', DescricaoReduzida: '', CodProdutosGrupos: '10', CodProdutosMarcas: '0', Referencia: 'OBRA X', UnidadeVenda: 'pc', UnidadeCompra: 'PC',
        PesoBruto: '785', PesoLiquido: '785', Largura: '0.25', Altura: '0.4', Comprimento: '4.83', PermiteVendaFracionada: '0', NCM: '68109100', CEST: '0000000', Origem: '0',
        Ativo: true, DataCadastro: '2025-10-14T09:25:08.000', CustoCotacaoLiquido: '0', Texto: '', Observacoes: null, ImprimeEtiquetas: true },
      { Cod: 7161, Descricao: 'PEL 2004 - TECFIL', CodProdutosGrupos: '8', CodProdutosMarcas: '17', UnidadeVenda: 'UN', UnidadeCompra: 'UN', NCM: '00', CEST: '1005800',
        Ativo: true, DataCadastro: '2023-05-02T10:00:00.000', CustoCotacaoLiquido: '125.9', Observacoes: 'Ver catálogo',
        Texto: '<p>EQUIVALE&nbsp;MANN <b>HU121</b></p><p><img src="data:image/png;base64,AAAA"></p><div>FILTRO &amp; CIA</div>', PermiteVendaFracionada: '1' },
      { Cod: 50, Descricao: 'COD DISPONIVEL', CodProdutosGrupos: '8', Ativo: true, UnidadeVenda: 'UN', UnidadeCompra: 'UN' },
      { Cod: 900, Descricao: 'LIXA', CodProdutosGrupos: '14', Ativo: true, UnidadeVenda: 'UN', UnidadeCompra: 'UN' },
      { Cod: 4944, Descricao: 'MONTAGEM', CodProdutosGrupos: '2', Ativo: true, UnidadeVenda: 'UN', UnidadeCompra: 'UN', ListServLC116: '702', CalcularISSQN: true, AliquotaISSQN: '3', CNAE: '43.99-1-99' },
    ],
    icms: [{ CodProdutos: 7161, CodEmpresas: 0, UF: 'I', CST: '', CSOSN: '102', Base: 0, Aliquota: 0, MVA: 0 }, { CodProdutos: 7161, CodEmpresas: '2', UF: 'SC', CST: '41', CSOSN: '' }],
    fornecedores: [{ CodProdutos: 7161, CodClientes: '1683' }, { CodProdutos: 7161, CodClientes: '1672' }, { CodProdutos: 7161, CodClientes: '1672' }],
    associar: [{ CodProdutos: 7161, CodClientes: '1672', CodProdutosAssociar: 'PEL2004', Multiplicador: '1', Divisor: '0', CodigoBarras: '7891342506601' },
      { CodProdutos: 7161, CodClientes: '1683', CodProdutosAssociar: '', Multiplicador: '1' }],
    precos: [{ CodProdutos: 7161, CodEmpresas: 0, CodProdutosPrecosTipos: 1, Preco: '17' }, { CodProdutos: 7161, CodEmpresas: 0, CodProdutosPrecosTipos: 97, Preco: '9' }],
    estoque: [
      { CodProdutos: 7161, CodEmpresas: '3', TipoEstoque: '1', CodClientes: '0', EstoqueAtual: '-1', Custo: '125.9', CustoMedio: '120', DataUltimaEntrada: '2025-10-29T00:00:00.000', DataUltimaSaida: null },
      { CodProdutos: 7161, CodEmpresas: '1', TipoEstoque: '1', CodClientes: '0', EstoqueAtual: '4', Custo: '125.9', CustoMedio: '118.5', EstoqueMinimo: '2', DataUltimaCompra: '1900-01-01T00:00:00.000' },
      { CodProdutos: 7161, CodEmpresas: '1', TipoEstoque: '3', CodClientes: '509', EstoqueAtual: '2' },
      { CodProdutos: 7161, CodEmpresas: '2', TipoEstoque: '1', CodClientes: null, EstoqueAtual: '0', Custo: '0', CustoMedio: '0' },
    ],
    formulacoes: [{ Cod: '145', CodProdutos: '10589', Descricao: 'PILAR', Padrao: false, Observacao: '' }, { Cod: '100', CodProdutos: '10589', Descricao: ' Padrao ', Padrao: true }],
    componentes: [
      { CodProdutosFormulacoes: '100', CodProdutos: '10589', CodComponentes: '7161', Quantidade: '0.4', Ordem: '2', PercentualPerda: '0' },
      { CodProdutosFormulacoes: '100', CodProdutos: '10589', CodComponentes: '4944', Quantidade: '525', Ordem: '1', PercentualPerda: '10', CalcularQuantidadePorUnidade: true },
      { CodProdutosFormulacoes: '145', CodProdutos: '10589', CodComponentes: '7161', Quantidade: '1', Ordem: '1', ArredondarQuantidade: true },
    ],
  });
  assert.deepEqual(Object.keys(docs).sort(), ['erp-contadores/produtos', 'erp-indices/formulacoes', 'erp-indices/produtos-0', 'erp-indices/produtos-1', 'erp-indices/produtos-2', 'erp-indices/produtos-3',
    'erp-produtos/10589', 'erp-produtos/4944', 'erp-produtos/50', 'erp-produtos/7161', 'erp-produtos/900']);
  const pilar = docs['erp-produtos/10589'], filtro = docs['erp-produtos/7161'], servico = docs['erp-produtos/4944'];
  assert.equal(pilar.descricao, 'Pilar P01');
  assert.deepEqual([pilar.tipo, pilar.grupo, pilar.marca, pilar.unidadeVenda, pilar.ncm, pilar.cest, pilar.ativo, pilar.dataCadastro], ['peca', '10', '', 'PC', '68109100', '', true, '2025-10-14']);
  assert.deepEqual([pilar.pesoBruto, pilar.largura, pilar.altura, pilar.comprimento, pilar.permiteVendaFracionada], [785, 0.25, 0.4, 4.83, false]);
  assert.equal('servico' in pilar, false);
  assert.deepEqual([filtro.tipo, filtro.marca, filtro.ncm, filtro.cest, filtro.custoCotacao, filtro.precoVenda, filtro.permiteVendaFracionada], ['uso_consumo', 'TRAMONTINA', '', '1005800', 125.9, 17, true]);
  assert.equal(filtro.observacoes, 'Ver catálogo\nEQUIVALE MANN HU121\nFILTRO & CIA');
  assert.deepEqual(filtro.icms, [{ empresa: '', uf: 'I', cst: '', csosn: '102', base: 0, aliquota: 0, mva: 0 }, { empresa: '2', uf: 'SC', cst: '41', csosn: '', base: 0, aliquota: 0, mva: 0 }]);
  assert.deepEqual(filtro.fornecedores, ['1672', '1683']);
  assert.deepEqual(filtro.codigosFornecedor, [{ fornecedor: '1672', codigo: 'PEL2004', multiplicador: 1, divisor: 0, codigoBarras: '7891342506601' }]);
  assert.equal(docs['erp-produtos/50'].ativo, false, 'COD DISPONIVEL is inactive');
  assert.deepEqual([docs['erp-produtos/900'].ativo, docs['erp-produtos/900'].tipo], [false, 'outro'], 'ESTOQUE INATIVO is inactive');
  assert.deepEqual([servico.tipo, servico.servico], ['servico', { listaLC116: '07.02', calcularISS: true, aliquotaISS: 3, cnae: '4399199', calcularIRRF: false, aliquotaIRRF: 0, reterCSLL: false }]);
  // Index part = code mod 4, entries in code order; the counter is the next code.
  assert.deepEqual((docs['erp-indices/produtos-1'].itens as Array<{ codigo: string }>).map((e) => e.codigo), ['7161', '10589']);
  assert.deepEqual((docs['erp-indices/produtos-0'].itens as Array<{ codigo: string }>).map((e) => e.codigo), ['900', '4944']);
  assert.deepEqual((docs['erp-indices/produtos-2'].itens as Array<{ codigo: string }>).map((e) => e.codigo), ['50']);
  assert.deepEqual((docs['erp-indices/produtos-1'].itens as unknown[])[0], {
    codigo: '7161', descricao: 'PEL 2004 - TECFIL', reduzida: '', referencia: '', ncm: '', unidade: 'UN', grupo: '8', marca: 'TRAMONTINA', tipo: 'uso_consumo', ativo: true, custo: 125.9, preco: 17,
    estoque: 3,
  });
  // Stock: only rows with data, by company/type/client; own stock (type 1) adds up in the index.
  assert.deepEqual(filtro.estoques, [
    { empresa: '1', tipo: '1', cliente: '', saldo: 4, custo: 125.9, custoMedio: 118.5, minimo: 2, maximo: 0, ultimaEntrada: '', ultimaSaida: '', ultimaCompra: '' },
    { empresa: '1', tipo: '3', cliente: '509', saldo: 2, custo: 0, custoMedio: 0, minimo: 0, maximo: 0, ultimaEntrada: '', ultimaSaida: '', ultimaCompra: '' },
    { empresa: '3', tipo: '1', cliente: '', saldo: -1, custo: 125.9, custoMedio: 120, minimo: 0, maximo: 0, ultimaEntrada: '2025-10-29', ultimaSaida: '', ultimaCompra: '' },
  ]);
  // Formulations: the default first, items by order; the formulations index has the components of all of the product's formulas.
  assert.deepEqual(pilar.formulacoes, [
    { codigo: '100', descricao: 'Padrao', padrao: true, observacao: '', itens: [
      { componente: '4944', quantidade: 525, perda: 10, ordem: 1, porUnidade: true, arredondar: false },
      { componente: '7161', quantidade: 0.4, perda: 0, ordem: 2, porUnidade: false, arredondar: false }] },
    { codigo: '145', descricao: 'PILAR', padrao: false, observacao: '', itens: [{ componente: '7161', quantidade: 1, perda: 0, ordem: 1, porUnidade: false, arredondar: true }] },
  ]);
  assert.deepEqual(docs['erp-indices/formulacoes'], { itens: [{ produto: '10589', componentes: ['4944', '7161'] }] });
  assert.deepEqual([filtro.formulacoes, servico.estoques], [[], []]);
  // 7161 and 4944 have the check digit (bases 716 and 494); 10589, 900 and 50 do not.
  assert.deepEqual(docs['erp-contadores/produtos'], { proximaBase: 717 });
  const vazio = { icms: [], fornecedores: [], associar: [], precos: [], estoque: [], formulacoes: [], componentes: [] };
  assert.throws(() => LIMPEZAS.produtos.converter({ ...vazio, grupos: [], marcas, produtos: [{ Cod: 1, CodProdutosGrupos: '99' }] }), /grupo 99/);
  const dois = [{ Cod: 27, CodProdutosGrupos: '6' }, { Cod: 35, CodProdutosGrupos: '6' }];
  const grupo6 = [{ Cod: 6, CodGrupoPai: '0' }];
  assert.throws(() => LIMPEZAS.produtos.converter({ ...vazio, grupos: grupo6, marcas, produtos: dois, formulacoes: [{ Cod: 1, CodProdutos: 27 }],
    componentes: [{ CodProdutosFormulacoes: 1, CodComponentes: 99 }] }), /componente 99, que não existe/);
  assert.throws(() => LIMPEZAS.produtos.converter({ ...vazio, grupos: grupo6, marcas, produtos: dois, formulacoes: [{ Cod: 1, CodProdutos: 27 }, { Cod: 2, CodProdutos: 35 }],
    componentes: [{ CodProdutosFormulacoes: 1, CodComponentes: 35 }, { CodProdutosFormulacoes: 2, CodComponentes: 27 }] }), /usa o próprio produto/);
});

test('limpeza Produtos: HTML to text, the LC 116 item format and the Elevor code check digit', () => {
  assert.deepEqual([1000, 1001, 1002, 1003, 1004, 7005, 7006].map(digitoVerificador), [6, 4, 2, 0, 9, 0, 8]);
  assert.deepEqual(['10006', '70050', '999999', '7', '10007'].map(codigoComDigito), [true, true, false, false, false]);
  assert.equal(textoDoHtml('<div>Equivalente a 48/50</div><br><p>A&#233; &lt;x&gt;</p>'), 'Equivalente a 48/50\nAé <x>');
  assert.deepEqual(['0702', '702', '07.02', '1712', '', null].map(itemLC116), ['07.02', '07.02', '07.02', '17.12', '', '']);
});

test('limpeza Cidades: code, name, UF, IBGE, CEP digits, TOM and ISS rate', () => {
  assert.deepEqual(cidadesDoElevor([
    { Cod: 4928, Descricao: ' Estrela ', Estado: 'rs', CodCidadeIBGE: '4307807', CEP: '95880-000', CodigoTOM: '8743', AliquotaISSQN: '3' },
    { Cod: 10, Descricao: 'Porto Alegre', Estado: 'RS', CodCidadeIBGE: 4314902, CEP: null, CodigoTOM: null, AliquotaISSQN: '0' },
  ]), [
    { codigo: '10', nome: 'Porto Alegre', uf: 'RS', ibge: '4314902', cep: '', tom: '', aliquotaISS: '' },
    { codigo: '4928', nome: 'Estrela', uf: 'RS', ibge: '4307807', cep: '95880000', tom: '8743', aliquotaISS: '3' },
  ]);
  assert.throws(() => cidadesDoElevor([{ Cod: 1, Descricao: 'X', Estado: '' }]), /sem código, nome ou UF/);
});

test('limpeza Pessoas: only the CPF is decrypted; only-employees stay out; phones, e-mails and vehicles inside; index and counter', () => {
  const cidades = [{ Cod: 4928, Descricao: 'Estrela', Estado: 'RS', CodCidadeIBGE: '4307807' }];
  const base = { Ativo: true, CodCidades: 4928, CEP: '95880-000', Endereco: ' Rua  A ', EnderecoNumero: '10', Bairro: 'Centro', DataCadastro: '2024-03-12T10:00:00.000' };
  const docs = pessoasDoElevor({
    cidades,
    clientes: [
      { ...base, Cod: 7, TipoPessoa: false, Descricao: 'Fulano de Tal', CPF: 'cifra:v1:A', RG: 'cifra:v1:B', DataNascimento: 'cifra:v1:C', Cliente: true, Telefone: '(51) 3712-0000', Email: 'Fulano@Ex.com; outro@ex.com' },
      { ...base, Cod: 12610, TipoPessoa: true, Descricao: 'Ledur Pré-Moldados', NomeFantasia: 'LEDUR', CNPJ: '00.000.000/0001-91', CPF: 'cifra:v1:VAZIO', Cliente: true, Fornecedor: true,
        InscricaoEstadual: '0123', ContribuinteICMS: 1, OptantePeloSimples: 4, CodVendedores: 7, CodEmpresasPadrao: 1, CodPedidosStatus: -1, Ativo: false },
      { ...base, Cod: 8, TipoPessoa: false, Descricao: 'Só Funcionário', CPF: 'cifra:v1:D', Funcionario: true },
    ],
    telefones: [{ Tabela: 'TAB_Clientes', CodCadastro: 7, CodTelefonesTipos: 3, Descricao: '(51) 99999-0000', DescricaoTelefone: 'celular dele' },
      { Tabela: 'TAB_Clientes', CodCadastro: 7, CodTelefonesTipos: 2, Descricao: '51 3712 0000' }, { Tabela: 'TAB_AgendaTelefones', CodCadastro: 7, Descricao: '1' }],
    tiposTelefone: [{ Cod: 2, Descricao: 'Comercial' }, { Cod: 3, Descricao: 'Celular' }],
    emails: [{ CodClientes: 7, Email: 'fulano@ex.com', Tipo: 1, Descricao: '&nbsp;' }, { CodClientes: 12610, Email: 'nf@ledur.com', Tipo: 2, Descricao: 'Notas' }],
    veiculos: [{ CodClientes: 12610, Placa: 'iqm-6971', UF: 'RS', DescricaoVeiculos: 'VEICULO', CPFMotorista: 'cifra:v1:E', Ativo: true }],
    dadosBancarios: [
      { CodClientes: 12610, Banco: 'Sicredi', NumeroBanco: '748', Agencia: 'cifra:v1:AG', Conta: 'cifra:v1:CT', ChavePix: 'cifra:v1:PIX', NomeTitular: 'cifra:v1:TIT', Ativo: true },
      { CodClientes: 12610, Banco: 'Sem conta', Ativo: true },
    ],
  }, {
    decifrar: (cifrado) => {
      if (typeof cifrado !== 'string' || !cifrado.startsWith('cifra:v1:')) return cifrado;
      const claro = ({ 'cifra:v1:A': '529.982.247-25', 'cifra:v1:VAZIO': '', 'cifra:v1:B': ' mg-12.345 ', 'cifra:v1:C': '1980-05-17T00:00:00.000',
        'cifra:v1:AG': '0258', 'cifra:v1:CT': '12.345-6', 'cifra:v1:PIX': 'nf@ledur.com', 'cifra:v1:TIT': 'Ledur ltda' } as Record<string, string>)[cifrado];
      if (claro === undefined) throw new Error(`decifrou ${cifrado}`);
      return claro;
    },
    cifrar: (valor) => `cifrado(${typeof valor === 'string' ? valor : JSON.stringify(valor)})`,
  }, '2026-12-10');
  assert.deepEqual(Object.keys(docs).sort(), ['erp-contadores/pessoas', 'erp-indices/pessoas-0', 'erp-indices/pessoas-1', 'erp-pessoas/12610', 'erp-pessoas/7']);
  const pf = docs['erp-pessoas/7'], pj = docs['erp-pessoas/12610'];
  assert.deepEqual([pf.tipo, pf.documento, pf.endereco, pf.cep, pf.cidade, pf.uf, pf.dataCadastro], ['F', '52998224725', 'Rua A', '95880000', '4928', 'RS', '2024-03-12']);
  for (const fora of ['RG', 'rg', 'dataNascimento', 'DataNascimento', 'Sexo', 'NomeMae']) assert.equal(fora in pf, false);
  assert.deepEqual([pf.rgCifrado, pf.nascimentoCifrado], ['cifrado(MG-12.345)', 'cifrado(1980-05-17)'], 'RG and birth date cleaned and encrypted again');
  assert.deepEqual([pj.rgCifrado, pj.nascimentoCifrado], ['', ''], 'legal entity: none (and nothing decrypted)');
  assert.equal(pj.dadosBancariosQuantidade, 1, 'the row without account or PIX key is dropped');
  assert.deepEqual(JSON.parse(String(pj.dadosBancariosCifrado).replace(/^cifrado\((.*)\)$/, '$1')), [{
    numeroBanco: '748', banco: 'SICREDI', agencia: '0258', digitoAgencia: '', conta: '123456', digitoConta: '', titular: 'LEDUR LTDA', documentoTitular: '',
    chavePix: 'nf@ledur.com', observacao: '', ativo: true }]);
  assert.deepEqual([pf.dadosBancariosCifrado, pf.dadosBancariosQuantidade], ['', 0]);
  assert.deepEqual(pf.telefones, [{ tipo: '', numero: '(51) 3712-0000', descricao: '' }, { tipo: 'Celular', numero: '(51) 99999-0000', descricao: 'celular dele' }]);
  assert.deepEqual(pf.emails, [{ email: 'fulano@ex.com', tipo: '', descricao: '' }, { email: 'outro@ex.com', tipo: '', descricao: '' }]);
  assert.deepEqual([pj.tipo, pj.documento, pj.fantasia, pj.cliente, pj.fornecedor, pj.contribuinteICMS, pj.optanteSimples, pj.vendedor, pj.ativo],
    ['J', '00000000000191', 'LEDUR', true, true, '1', '4', '7', false]);
  assert.deepEqual(pj.veiculos, [{ placa: 'IQM6971', uf: 'RS', modelo: 'VEICULO' }]);
  assert.deepEqual(pj.emails, [{ email: 'nf@ledur.com', tipo: '2', descricao: 'Notas' }]);
  assert.deepEqual((docs['erp-indices/pessoas-1'].itens as unknown[])[0], {
    codigo: '7', nome: 'Fulano de Tal', fantasia: '', tipo: 'F', documento: '52998224725', cidade: 'Estrela', uf: 'RS', telefone: '(51) 3712-0000',
    cliente: true, fornecedor: false, transportador: false, ativo: true,
  });
  assert.deepEqual((docs['erp-indices/pessoas-0'].itens as Array<{ codigo: string }>).map((e) => e.codigo), ['12610']);
  assert.deepEqual(docs['erp-contadores/pessoas'], { proximo: 12611 });
  assert.equal(soFuncionario({ Funcionario: true, Cliente: true }), false);
  assert.deepEqual(telefonesDe('51 1111-2222 / 51 3333-4444', [], new Map()).map((t) => t.numero), ['51 1111-2222', '51 3333-4444']);
  assert.deepEqual(emailsDe('', [{ Email: ' ', Tipo: 1 }]), []);
  assert.deepEqual(['1980-05-17T00:00:00', '1899-01-01', '2027-01-01', '1980-02-30', '', null].map((d) => nascimentoLimpo(d, '2026-12-10')), ['1980-05-17', '', '', '', '', '']);
  assert.equal(rgLimpo('  12  345 '), '12 345');
});

test('limpeza Pessoas: CPF and CNPJ check digits', () => {
  assert.deepEqual(['52998224725', '52998224724', '11111111111', '123'].map(cpfValido), [true, false, false, false]);
  assert.deepEqual(['00000000000191', '00000000000192', '11111111111111'].map(cnpjValido), [true, false, false]);
});

// Um Elevor em miniatura, inventado: recibo de dois títulos com juros e desconto, acerto, boleto sem recibo, transferência com o ano
// errado, adiantamento, nota à vista, cheque compensado e a conciliação N para N.
const miniElevor = (): FontesFinanceiro => {
  const t = (Cod: number, Tipo: string, Valor: number, ValorPago: number, mais: object = {}) => ({
    Cod, Tipo, Valor, ValorPago, CodEmpresas: 1, CodClientes: 7, Numero: `NF${Cod}`, Sequencia: 1, TotalParcelas: null, CodFinanceiroTipoDocumentos: 20, CodFinanceiroTitulosSituacao: 1,
    DataEmissao: '2026-01-05T00:00:00.000', DataVencimento: '2026-02-05T00:00:00.000', DataProgramacao: '2026-02-05T00:00:00.000', CodPlanoContas: 116, Adiantamento: 0, CodBancos: 0, ...mais });
  const m = (Cod: number, CodBancos: number, Tipo: number, Valor: number, mais: object = {}) => ({
    Cod, CodBancos, Tipo, Valor, CodEmpresas: 1, CodPlanoContas: 116, Data: '2026-02-05T00:00:00.000', DataCriacao: '2026-02-05T10:00:00.000', Historico: `MOV ${Cod}`, Numero: 'SN', ...mais });
  const b = (Cod: number, CodFinanceiroTitulos: number, Valor: number, CodFinanceiroRecibos: number, mais: object = {}) => ({
    Cod, CodFinanceiroTitulos, Valor, CodFinanceiroRecibos, Juros: 0, Multa: 0, Desconto: 0, CodBancos: 5, Data: '2026-02-05T00:00:00.000', DataCriacao: '2026-02-05T10:00:00.000', ...mais });
  const x = (Cod: number, CodBancos: number, Valor: number, ID: string) => ({ Cod, CodBancos, Valor, ID, Data: '2026-02-05T00:00:00.000', Historico: 'pix', Documento: '1' });
  return {
    titulos: [
      t(1, 'P', 100, 100, { Numero: 'A', Sequencia: 1 }), t(2, 'P', 200, 200, { Numero: 'A', Sequencia: 2 }), t(3, 'P', 50, 50, { Adiantamento: 1, CodFinanceiroAdiantamentos: 9, CodFinanceiroTitulosSituacao: 2 }),
      t(4, 'R', 50, 50), t(5, 'R', 80, 80, { NossoNumero: '6001' }), t(6, 'P', 500, 100, { CodClientes: 99 }),
    ],
    rateioTitulos: [
      { Cod: 1, CodFinanceiroTitulos: 1, CodCentrosCusto: 5, CodSubCentrosCusto: null, Valor: 100 }, { Cod: 2, CodFinanceiroTitulos: 2, CodCentrosCusto: 5, CodSubCentrosCusto: null, Valor: 200 },
      { Cod: 3, CodFinanceiroTitulos: 3, CodCentrosCusto: 2, Valor: 50 }, { Cod: 4, CodFinanceiroTitulos: 3, CodCentrosCusto: 2, Valor: 50 }, // em dobro
      { Cod: 5, CodFinanceiroTitulos: 4, CodCentrosCusto: 2, Valor: 50 }, { Cod: 6, CodFinanceiroTitulos: 5, CodCentrosCusto: 2, Valor: 80 },
      { Cod: 7, CodFinanceiroTitulos: 6, CodCentrosCusto: 2, Valor: 300 }, { Cod: 8, CodFinanceiroTitulos: 6, CodCentrosCusto: 5, CodSubCentrosCusto: 49, Valor: 200 },
    ],
    baixas: [
      b(11, 1, 100, 21, { Juros: 3 }), b(12, 2, 200, 21, { Desconto: 8 }), b(13, 3, 50, 22, { CodBancos: 12 }), b(14, 4, 50, 22, { CodBancos: 12 }), b(15, 5, 80, 0),
      b(16, 6, 100, 23, { Data: '2026-12-26T00:00:00.000', DataCriacao: '2026-03-17T10:00:00.000' }),
    ],
    recibos: [
      { Cod: 21, Tipo: 'P', Situacao: 'N', CodEmpresas: 1, Numero: 1 }, { Cod: 22, Tipo: 'A', Situacao: 'N', CodEmpresas: 1, Numero: 2 }, { Cod: 23, Tipo: 'P', Situacao: 'N', CodEmpresas: 1, Numero: 3 },
      { Cod: 24, Tipo: 'C', Situacao: 'N', CodEmpresas: 1, CodFinanceiroAdiantamentos: 9, Valor: 50, Data: '2026-01-05T00:00:00.000', DataCriacao: '2026-01-05T10:00:00.000' },
      { Cod: 25, Tipo: 'P', Situacao: 'C', CodEmpresas: 1, CodClientes: 7, Valor: 10, Data: '2028-07-22T00:00:00.000', DataCriacao: '2024-08-17T10:00:00.000', MotivoCancelamento: 'DATA ERRADA' },
    ],
    movimentos: [
      m(101, 5, 1, 100, { CodFinanceiroTitulosPagamentos: 11 }), m(102, 5, 1, 3, { CodFinanceiroTitulosPagamentos: 11, ValorAdicionalBaixaTitulos: 1, CodPlanoContas: 226 }),
      m(103, 5, 1, 200, { CodFinanceiroTitulosPagamentos: 12 }), m(104, 5, 0, 8, { CodFinanceiroTitulosPagamentos: 12, ValorAdicionalBaixaTitulos: 1, CodPlanoContas: 215 }),
      m(105, 12, 1, 50, { CodFinanceiroTitulosPagamentos: 13 }), m(106, 12, 0, 50, { CodFinanceiroTitulosPagamentos: 14 }), m(107, 5, 0, 80, { CodFinanceiroTitulosPagamentos: 15 }),
      m(108, 5, 1, 100, { CodFinanceiroTitulosPagamentos: 16, Data: '2026-12-26T00:00:00.000', DataCriacao: '2026-03-17T10:00:00.000' }),
      m(109, 5, 1, 40, { TransferenciaEntreBancos: 1 }), m(110, 1, 0, 40, { TransferenciaEntreBancos: 1, CodFinanceiroBancosCaixaOrigemTransferencia: 109, Data: '2616-02-05T00:00:00.000' }),
      m(111, 5, 0, 50, { CodFinanceiroAdiantamentos: 9, Adiantamento: 1, Historico: '99 - FULANO DE TAL - VALE', CodClientes: 99 }), m(112, 12, 0, 70, { CodNotas: 300 }),
      m(113, 2, 1, 60, { CodCheques: 1, CodChequesMovimentacoes: 2 }), m(114, 12, 0, 60, { CodCheques: 1, CodChequesMovimentacoes: 2 }), m(115, 2, 0, 60, { CodCheques: 1, CodFinanceiroAdiantamentos: 8 }),
      m(116, 1, 0, 1000, { Historico: 'saldo inicial', Data: '2025-12-31T00:00:00.000' }), m(117, 5, 1, 15, { Historico: 'COMÃ©RCIO' }), m(118, 5, 1, 15),
    ],
    rateioMovimentos: [{ Cod: 1, CodFinanceiroBancosCaixa: 101, CodCentrosCusto: 5, Valor: 100 }, { Cod: 2, CodFinanceiroBancosCaixa: 103, CodCentrosCusto: 5, Valor: 200 }],
    extratos: [x(201, 5, -295, 'F1'), x(202, 5, 80, 'F2'), x(203, 5, 80, 'F2'), x(204, 5, -15, 'F4'), x(205, 1, 40, 'F5')],
    pares: [
      ...[101, 102, 103, 104].map((c, i) => ({ Cod: 301 + i, CodFinanceiroBancosCaixa: c, CodFinanceiroBancosCaixaExtratos: 201, LancamentoAutomatico: false })),
      { Cod: 305, CodFinanceiroBancosCaixa: 107, CodFinanceiroBancosCaixaExtratos: 202, LancamentoAutomatico: true },
      { Cod: 306, CodFinanceiroBancosCaixa: 117, CodFinanceiroBancosCaixaExtratos: 204 }, { Cod: 307, CodFinanceiroBancosCaixa: 118, CodFinanceiroBancosCaixaExtratos: 204 }, // dois para uma linha
      { Cod: 308, CodFinanceiroBancosCaixa: 112, CodFinanceiroBancosCaixaExtratos: 205 }, // contas diferentes
    ],
    cheques: [{ cod: 1, Tipo: 'R', Status: 1, CodEmpresas: 1, CodClientes: 7, Numero: '55', Valor: 60, Data: '2026-02-01T00:00:00.000', Vencimento: '2026-02-04T00:00:00.000', DataLiquidacao: '2026-02-05T00:00:00.000', TitularCPFCNPJ: 'x', CodFinanceiroAdiantamentos: 8 }],
    movCheques: [{ Cod: 1, CodCheques: 1, Status: 2, CodBancos: 0, Data: '2026-02-01T00:00:00.000' }, { Cod: 2, CodCheques: 1, Status: 1, CodBancos: 12, Data: '2026-02-05T00:00:00.000' }],
    adiantamentos: [{ Cod: 9, Tipo: 'P', CodClientes: 7, Valor: 50, Situacao: 'N' }], formasAdiantamento: [{ Cod: 1, CodFinanceiroAdiantamentos: 9, Tipo: 1, Valor: 50, CodBancos: 5, Data: '2026-01-05T00:00:00.000' }],
    ocorrencias: [{ Cod: 1, CodFinanceiroTitulos: 5, Data: '2026-01-06T00:00:00.000', Ocorrencia: '06 - Liquidação' }],
  } as unknown as FontesFinanceiro;
};

test('limpeza Financeiro: one movement per receipt, with the interest and discount plans, the receipts split or created, and balances equal to Elevor', () => {
  const f = miniElevor();
  const { documentos: d, avisos } = financeiroDoElevor(f, new Map([['7', 'AÇOS TESTE']]), () => '529.982.247-25');
  // O recibo 21: dois títulos, quatro movimentos no Elevor, um no ERP, pelo líquido e com os encargos nos planos deles.
  assert.deepEqual([d['erp-recibos/21'].total, d['erp-recibos/21'].movimento, d['erp-recibos/21'].titulos], [295, '101', ['1', '2']]);
  const m = d['erp-movimentos/101'];
  assert.deepEqual([m.natureza, m.valor, m.elevor, m.origem], ['S', 295, ['101', '102', '103', '104'], { tipo: 'recibo', codigo: '21' }]);
  assert.deepEqual(m.rateio, [
    { plano: '116', centro: '5', subcentro: '', valor: 300 }, { plano: '226', centro: '', subcentro: '', valor: 3 }, { plano: '215', centro: '', subcentro: '', valor: -8 }]);
  assert.equal(d['erp-movimentos/102'], undefined);
  // O acerto (a pagar e a receber) vira dois recibos; a baixa do boleto sem recibo ganha o seu.
  assert.deepEqual([d['erp-recibos/22'].tipo, d['erp-recibos/500022'].tipo, d['erp-recibos/22'].partes], ['P', 'R', ['22', '500022']]);
  assert.deepEqual([d['erp-recibos/600015'].tipo, d['erp-recibos/600015'].total, d['erp-movimentos/107'].documento], ['R', 80, 'Recibo 600015']);
  // Recibo do adiantamento e o cancelado ficam sem baixa e sem movimento; o cancelado mantém a data.
  assert.deepEqual([d['erp-recibos/24'].titulos, d['erp-recibos/24'].movimento, d['erp-recibos/25'].situacao, d['erp-recibos/25'].data], [['3'], '', 'C', '2028-07-22']);
  // Títulos: parcelas do mesmo documento, saldo, rateio em dobro, boleto e o nome tirado do histórico.
  assert.deepEqual([d['erp-titulos/2'].grupo, d['erp-titulos/2'].parcelas, d['erp-titulos/2'].situacaoFinanceira], ['1', 2, 'baixado']);
  assert.deepEqual([d['erp-titulos/6'].saldo, d['erp-titulos/6'].situacaoFinanceira, d['erp-titulos/6'].nomePessoa], [400, 'parcial', 'FULANO DE TAL']);
  assert.deepEqual(d['erp-titulos/3'].rateio, [{ plano: '116', centro: '2', subcentro: '', valor: 50 }]);
  assert.equal((d['erp-titulos/5'].boleto as { ocorrencias: unknown[] }).ocorrencias.length, 1);
  assert.deepEqual((d['erp-indices/titulos-abertos-P'].itens as Array<{ codigo: string }>).map((i) => i.codigo), ['6']);
  // Datas com o ano errado, dos dois lados da baixa.
  assert.deepEqual([d['erp-recibos/23'].data, d['erp-movimentos/108'].data, (d['erp-titulos/6'].baixas as Array<{ data: string }>)[0].data, d['erp-movimentos/110'].data],
    ['2025-12-26', '2025-12-26', '2025-12-26', '2026-02-05']);
  // Origens: transferência, adiantamento, nota e cheque.
  assert.deepEqual([d['erp-movimentos/110'].contrapartida, d['erp-movimentos/109'].rateio], [{ conta: '5', movimento: '109' }, []]);
  assert.deepEqual(['111', '112', '113', '115', '116'].map((c) => (d[`erp-movimentos/${c}`].origem as { tipo: string }).tipo), ['adiantamento', 'nota', 'cheque', 'cheque', 'lancamento']);
  assert.deepEqual([d['erp-movimentos/116'].saldoInicial, d['erp-movimentos/116'].rateio, d['erp-movimentos/117'].historico], [true, [], 'COMÉRCIO']);
  const c = d['erp-cheques/1'];
  assert.deepEqual([c.status, c.conta, c.liquidado, c.documentoTitular, (c.movimentacoes as Array<{ movimento: string }>).map((x) => x.movimento)], ['compensado', '12', true, '52998224725', ['', '114']]);
  // Conciliação: o grupo N para N; a linha com dois lançamentos e o par entre contas ficam sem conciliar; o FITID repetido ganha "-2".
  assert.deepEqual(d['erp-conciliacoes/301'], { codigo: '301', conta: '5', extratos: ['5_F1'], movimentos: ['101'], valor: -295, tipo: 'manual', uid: 'elevor' });
  assert.equal(d['erp-conciliacoes/305'].tipo, 'lancamento');
  assert.deepEqual([d['erp-movimentos/101'].conciliacao, d['erp-movimentos/117'].conciliacao, d['erp-extratos/1_F5'].conciliacao, d['erp-extratos/5_F2-2'].conciliacao], ['301', null, null, null]);
  // Saldos por mês e a conferência com o Elevor.
  assert.deepEqual(d['erp-saldos/5'].meses, { '2025-12': { entradas: 0, saidas: 100, saldo: -100 }, '2026-02': { entradas: 130, saidas: 365, saldo: -335 } });
  const r = conferirFinanceiro(f, d);
  assert.deepEqual(r.filter((l) => l.startsWith('DIFERENÇA')), []);
  assert.ok(r.length > 15);
  delete d['erp-movimentos/109'];
  assert.ok(conferirFinanceiro(f, d).some((l) => l.startsWith('DIFERENÇA')), 'a missing side is caught');
  assert.match(avisos.join(' '), /1 de acerto.*1 criados.*rateio em dobro/);
});

test('limpeza Financeiro: mistyped year goes back, a boleto posted weeks ahead stays, and double-decoded text is fixed', () => {
  assert.equal(dataCorrigida('2616-02-02T00:00:00.000', '2026-02-02T10:00:00.000'), '2026-02-02');
  assert.equal(dataCorrigida('2026-12-26', '2026-03-17'), '2025-12-26');
  assert.equal(dataCorrigida('2025-04-28', '2025-02-11'), '2025-04-28');
  assert.equal(dataCorrigida('2024-01-15', '2025-01-19'), '2024-01-15');
  assert.equal(consertarTexto('COMÃ©RCIO e AÇÃO'), 'COMÉRCIO e AÇÃO');
});

test('limpeza Regras da Conciliação: Elevor rules with the value and date ranges; the repeated filter comes inactive', () => {
  const r = (Cod: number, mais: object) => ({
    Cod, HistoricoExtrato: 'Resgate Automatico', Documento: '', CodBancos: 4, ValorInicial: 0, ValorFinal: 0, DataInicial: '', DataFinal: '', CodPlanoContas: 252, CodCentrosCusto: 2,
    Historico: 'RESGATE AUTOMATICO', CodBancoTransferencia: 0, ...mais }) as never;
  const itens = regrasConciliacaoDoElevor([
    r(21, { CodCentrosCusto: 7 }), r(18, {}), r(5, { HistoricoExtrato: 'TARIFA', Documento: 'cob1', ValorInicial: 1.8, ValorFinal: 1.8, DataInicial: '01/10/2023', DataFinal: '31/12/2050' })]);
  assert.deepEqual(itens.map((i) => [i.codigo, i.ativo]), [['5', '1'], ['18', '1'], ['21', '']]);
  assert.deepEqual(itens[0], {
    codigo: '5', texto: 'TARIFA', documento: 'COB1', conta: '4', valorDe: '1.8', valorAte: '1.8', dataDe: '2023-10-01', dataAte: '2050-12-31', valePara: 'A', plano: '252', centro: '2',
    historico: 'RESGATE AUTOMATICO', ativo: '1' });
  assert.throws(() => regrasConciliacaoDoElevor([r(1, { HistoricoExtrato: '' })]), /sem texto e documento/);
});

// ---------------- Estrutura das DREs (2026-12-15) ----------------
import { dreDoElevor } from '../tools/erp-elevor/limpezaDre';

test('DRE do Elevor: items in Sequencia order, P = account and I = item lines, dangling references dropped with a notice', () => {
  const avisos: string[] = [];
  const itens = [
    { Cod: '113', Sequencia: '3', Descricao: '(=)RECEITA  LÍQUIDA', TipoCusto: '0' }, { Cod: '111', Sequencia: '1', Descricao: '(=) RECEITA BRUTA', TipoCusto: '0' },
    { Cod: '160', Sequencia: '6', Descricao: 'CMV - COMPOSIÇÃO', TipoCusto: '1' },
  ];
  const contas = [
    { Cod: '2', CodFinanceiroDreItens: '113', Tipo: 'I', Operador: '-', CodPlanoContas: '120' },
    { Cod: '1', CodFinanceiroDreItens: '113', Tipo: 'I', Operador: '+', CodPlanoContas: '111' },
    { Cod: '3', CodFinanceiroDreItens: '111', Tipo: 'P', Operador: '+', CodPlanoContas: '89' },
    { Cod: '4', CodFinanceiroDreItens: '111', Tipo: 'P', Operador: '+', CodPlanoContas: '353' },
  ];
  const r = dreDoElevor(itens, contas, 'CodFinanceiroDreItens', new Set(['89']), (a) => avisos.push(a));
  assert.deepEqual(r, [
    { codigo: '111', sequencia: 1, descricao: '(=) RECEITA BRUTA', linhas: [{ operador: '+', tipo: 'conta', codigo: '89' }] },
    { codigo: '113', sequencia: 3, descricao: '(=) RECEITA LÍQUIDA', linhas: [{ operador: '+', tipo: 'item', codigo: '111' }] },
    { codigo: '160', sequencia: 6, descricao: 'CMV - COMPOSIÇÃO', custo: true, linhas: [] },
  ]);
  assert.equal(avisos.length, 2);
});

// ---------------- Contabilidade (2026-12-15) ----------------
import { conferirContabilidade, contabilidadeDoElevor } from '../tools/erp-elevor/limpezaContabilidade';

test('Contabilidade do Elevor: one document per entry number with its debit/credit lines and origin; yearly index by month, company and account', () => {
  const l = (cod: number, nr: number, tipo: string, tl: string, conta: string, valor: unknown, extra: Record<string, unknown> = {}) => ({
    Cod: String(cod), NrLancamento: String(nr), Tipo: tipo, TipoLancamento: tl, ContaNumero: conta, Valor: valor, CodEmpresas: '3', Data: '2024-02-19T00:00:00.000',
    CodHistoricos: '12', HistoricoComplementar: 'PGTO. 85 a PARABONI  COMÃ©RCIO', CodClientes: '2909', CodCentrosCusto: null, CodFinanceiroTitulos: '877',
    CodFinanceiroTitulosPagamentos: '980', CodFinanceiroBancosCaixa: '0', CodNotas: '0', NrNota: null, CodProducoes: '0', ...extra,
  });
  const linhas = [
    l(10000, 4627, 'CP', 'C', '252', 445.11), l(9999, 4627, 'CP', 'D', '251', '445.11'),
    l(11050, 5148, 'CR', 'D', '222', 4.49, { CodEmpresas: '1', Data: '2025-01-08T00:00:00.000' }), l(11051, 5148, 'CR', 'C', '250', 246.15, { CodEmpresas: '1', Data: '2025-01-08T00:00:00.000' }),
    l(11052, 5148, 'CR', 'D', '252', 241.66, { CodEmpresas: '1', Data: '2025-01-08T00:00:00.000', CodCentrosCusto: '5' }),
    l(1, 21, 'NT', 'C', '269', '5799', { CodFinanceiroTitulos: '0', CodFinanceiroTitulosPagamentos: '0', CodNotas: '22', NrNota: '14' }),
    l(2, 21, 'NT', 'D', '250', '5799', { CodFinanceiroTitulos: '0', CodFinanceiroTitulosPagamentos: '0', CodNotas: '22', NrNota: '14', CodProducoes: '7' }),
    l(3, null as unknown as number, 'BC', 'D', '1', 1),
  ];
  const avisos: string[] = [];
  const docs = contabilidadeDoElevor(linhas, [{ Ano: '2025', CodEmpresas: '1', ContaNumero: '369', Tipo: 'D', Saldo: '5000' }], (a) => avisos.push(a));
  assert.deepEqual(docs['erp-contabilidade/9999'], {
    codigo: '9999', numero: '4627', empresa: '3', data: '2024-02-19', historico: '12', complemento: 'PGTO. 85 a PARABONI COMÉRCIO', pessoa: '2909',
    origem: { tipo: 'pagar', titulo: '877', baixa: '980' },
    linhas: [{ conta: '251', natureza: 'D', valor: 445.11, centro: '' }, { conta: '252', natureza: 'C', valor: 445.11, centro: '' }], contas: ['251', '252'], valor: 445.11,
  });
  assert.deepEqual((docs['erp-contabilidade/1'] as { origem: unknown }).origem, { tipo: 'outro', nota: '22', numeroNota: '14' }, 'a line points to a production');
  assert.equal((docs['erp-contabilidade/11050'] as { valor: number }).valor, 246.15);
  assert.deepEqual(docs['erp-indices/contabil-2024'], { ano: 2024, lancamentos: 2, iniciais: {}, valores: { '02|3|251': [445.11, 0], '02|3|252': [0, 445.11], '02|3|269': [0, 5799], '02|3|250': [5799, 0] } });
  assert.deepEqual((docs['erp-indices/contabil-2025'] as { iniciais: unknown }).iniciais, { '1|369': 5000 });
  assert.equal(avisos.length, 2, 'no entry number; the production origin');
  const conf = conferirContabilidade(linhas, docs);
  assert.ok(conf.every((c) => c.startsWith('igual')), conf.join('\n'));
});

test('Contabilidade do Elevor: the same number on another day or company is another entry; a line without D/C goes to the side that balances', () => {
  const l = (cod: number, nr: number, emp: string, dia: string, tl: string, conta: string, valor: number) => ({
    Cod: String(cod), NrLancamento: String(nr), Tipo: 'BC', TipoLancamento: tl, ContaNumero: conta, Valor: valor, CodEmpresas: emp, Data: `${dia}T00:00:00.000`,
  });
  const linhas = [
    l(45921, 19980, '3', '2025-02-03', 'C', '252', 176200), l(45922, 19980, '3', '2025-02-03', 'D', '252', 176200),
    l(45923, 19980, '3', '2025-02-04', 'C', '252', 5100), l(45924, 19980, '3', '2025-02-04', 'D', '252', 5100),
    l(63826, 19980, '1', '2025-02-04', 'C', '340', 5100), l(63827, 19980, '1', '2025-02-04', 'D', '369', 5100),
    l(43418, 18604, '2', '2025-02-03', '', '270', 116), l(43419, 18604, '2', '2025-02-03', 'C', '280', 116),
    l(43459, 18636, '2', '2025-02-03', 'D', '188', 50456.1),
  ];
  const avisos: string[] = [];
  const docs = contabilidadeDoElevor(linhas, [], (a) => avisos.push(a));
  const lanc = Object.entries(docs).filter(([k]) => k.startsWith('erp-contabilidade/')).map(([k, d]) => [k, d.numero, d.empresa, d.data]);
  assert.deepEqual(lanc, [
    ['erp-contabilidade/45921', '19980', '3', '2025-02-03'], ['erp-contabilidade/45923', '19980', '3', '2025-02-04'], ['erp-contabilidade/63826', '19980', '1', '2025-02-04'],
    ['erp-contabilidade/43418', '18604', '2', '2025-02-03'], ['erp-contabilidade/43459', '18636', '2', '2025-02-03'],
  ]);
  assert.deepEqual((docs['erp-contabilidade/43418'].linhas as Array<{ natureza: string }>).map((x) => x.natureza), ['D', 'C']);
  assert.deepEqual(avisos.map((a) => a.split(' ')[0]), ['2', '1', '1'], 'repeated numbers, lines without D/C, one-sided entries');
  assert.ok(conferirContabilidade(linhas, docs).every((c) => c.startsWith('igual')), conferirContabilidade(linhas, docs).join('\n'));
});

test('Contabilidade do Elevor: the bank entry dated 2616 takes the date the Financeiro import gave its movement', () => {
  const l = (cod: number, tl: string, conta: string) => ({ Cod: String(cod), NrLancamento: '42702', Tipo: 'BC', TipoLancamento: tl, ContaNumero: conta, Valor: 136.21, CodEmpresas: '3', Data: '2616-02-02T00:00:00.000', CodFinanceiroBancosCaixa: '25217' });
  const linhas = [l(88565, 'C', '275'), l(88566, 'D', '5')];
  const docs = contabilidadeDoElevor(linhas, [], () => undefined);
  assert.equal(docs['erp-contabilidade/88565'].data, '2026-02-02');
  assert.deepEqual(Object.keys(docs).filter((k) => k.startsWith('erp-indices/')), ['erp-indices/contabil-2026']);
  assert.ok(conferirContabilidade(linhas, docs).every((c) => c.startsWith('igual')));
});

test('limpeza Comercial: frete pelos códigos da NF-e, datas do Elevor em dd/mm/aaaa e o sentido da nota para a Ledur', () => {
  assert.deepEqual(['1', '2', '3', '4', '5', '9', '0', null].map(freteNFe), ['0', '1', '2', '3', '4', '9', '', '']);
  assert.equal(dataBr('05/03/2026 14:07:09'), '2026-03-05T14:07:09');
  assert.equal(dataBr('05/03/2026 14:07'), '2026-03-05T14:07:00');
  assert.equal(dataBr('05/03/2026'), '2026-03-05');
  assert.equal(dataBr(null), '');
  assert.equal(sentidoNota({ EmissaoPropria: 'N', Tipo: true }), 'E', 'a nota de terceiro é sempre entrada');
  assert.equal(sentidoNota({ EmissaoPropria: 'S', Tipo: true }), 'S');
  assert.equal(sentidoNota({ EmissaoPropria: 'S', Tipo: false }), 'E');
});

test('limpeza Comercial: as colunas comuns vão aninhadas, sem vazio nem zero, e não trocam o que a regra própria pôs', () => {
  const doc = camposDe('TAB_Notas', { PlacaTransportador: ' ABC1D23 ', ValorFrete: 0, ValorContabil: '10.5', CodEmpresas: 2, CodVendedor: 0 }, { valorTotal: 99 });
  assert.deepEqual(doc, { valorTotal: 99, empresa: '2', transporte: { placa: 'ABC1D23' } });
  assert.deepEqual(semPrefixo(camposDe('TAB_NotasItensImpostosEntrada', { CFOP: '6101' }), 'xml'), { cfop: '6101' }, 'o xml do item não se repete dentro dele');
});

test('limpeza Comercial: o Kardex refaz o saldo pela data, o acerto vira a diferença e o saldo final é o do Elevor', () => {
  const avisos: string[] = [];
  const base = { CodEmpresas: 1, CodProdutos: 10, TipoEstoque: 1, CodClientesEstoque: 0 };
  const kardex = [
    { ...base, Cod: 1, Data: '2026-01-10T00:00:00.000', Situacao: 'E', QuantidadeNota: 10, EstoqueAtual: 10, CodNotas: 7, NumeroNota: 70 },
    { ...base, Cod: 2, Data: '2026-01-12T00:00:00.000', Situacao: 'A', QuantidadeNota: 8, EstoqueAtual: 8, Motivo: 'Contagem 3' },
    // lançado depois, com data antes do acerto: a corrente do Elevor segue o Cod
    { ...base, Cod: 3, Data: '2026-01-11T00:00:00.000', Situacao: 'S', QuantidadeNota: 3, EstoqueAtual: 5 },
    { ...base, Cod: 4, Data: '2026-01-13T00:00:00.000', Situacao: 'S', QuantidadeNota: 1, EstoqueAtual: 4, CodProducoes: 9 },
    { CodEmpresas: 1, CodProdutos: 10, TipoEstoque: 3, CodClientesEstoque: 55, CodClientes: 55, Cod: 5, Data: '2026-01-10T00:00:00.000', Situacao: 'E', QuantidadeNota: 2, EstoqueAtual: 2 },
  ];
  const { documentos, finais } = kardexDoElevor(kardex, [{ CodKardex: 1, ValorUnitario: 5, ValorFrete: 0 }], (a) => avisos.push(a));
  const k = (cod: number) => documentos[`erp-kardex/${cod}`];
  assert.deepEqual([k(2).tipo, k(2).quantidade, k(2).saldoInformado, (k(2).origem as { tipo: string }).tipo], ['S', 2, 8, 'contagem']);
  assert.deepEqual([1, 3, 2, 4].map((c) => k(c).saldoApos), [10, 7, 5, 4], 'na ordem da data: 10, −3, −2 (acerto), −1');
  assert.deepEqual(k(1).origem, { tipo: 'nota', codigo: '7', numero: '70' });
  assert.deepEqual(k(4).origem, { tipo: 'producao', codigo: '9' });
  assert.deepEqual(k(1).composicaoCusto, { valorUnitario: 5 });
  assert.equal(k(5).terceiro, '55');
  assert.equal(k(5).chave, '10|1|3|55');
  assert.equal(finais.get('10|1|1|'), 4);
});

test('limpeza Produção: o status 0 vale, a OP leva componentes e pedidos, a cancelada fica sem estoque e o Kardex confere', () => {
  const status = [
    { Cod: 1, Descricao: 'Finalizado', AtualizaEstoque: true, Finalizado: true }, { Cod: 11, Descricao: 'AJUSTE DE CUSTOS', ListarPainelProducoes: true },
    { Cod: 2, Descricao: '101 - ESTRIBO', ListarPainelProducoes: true }, { Cod: 9, Descricao: '100 Ag. Projeto', ListarPainelProducoes: true },
    { Cod: 0, Descricao: 'Aberto', ListarPainelProducoes: true },
  ];
  assert.deepEqual(statusProducaoDoElevor(status).map((s) => [s.codigo, s.sequencia]), [['0', 1], ['9', 2], ['2', 3], ['11', 4], ['1', 5]]);
  const op = { CodEmpresas: 1, CodClientes: 7, CodProdutos: 100, Quantidade: 2, DataAbertura: '2026-01-05T00:00:00.000', TipoEstoqueProdutoFinal: 1, TipoEstoqueBaixaComponentes: 1 };
  const mov = (CodProducoes: number, CodProdutos: number, Situacao: string, QuantidadeNota: number) => ({ CodProducoes, CodProdutos, Situacao, QuantidadeNota });
  const fontes = {
    status,
    producoes: [
      { ...op, Cod: 1, CodProducoesStatus: 1, Situacao: 'N', EstoqueAtualizado: true, DataFechamento: '2026-01-09T00:00:00.000', DataAtualizacaoEstoque: '2026-01-09T00:00:00.000' },
      { ...op, Cod: 2, CodProducoesStatus: 1, Situacao: 'C', EstoqueAtualizado: true, MotivoCancelamento: 'erro' },
      { ...op, Cod: 3, CodProducoesStatus: 0, Situacao: 'N', EstoqueAtualizado: null },
    ],
    componentes: [
      { Cod: 2, CodProducoes: 1, CodProdutos: 20, Quantidade: 1.5, CustoMedio: 3 }, { Cod: 1, CodProducoes: 1, CodProdutos: 10, Quantidade: 4, CustoMedio: 0 },
      { Cod: 3, CodProducoes: null, CodProdutos: 10, Quantidade: 1, CustoMedio: 1 },
    ],
    ligacoes: [{ Cod: 1, CodProducoes: 1, CodPedidosItens: 900 }],
    pedidosItens: [{ Cod: 900, CodPedidos: 55, Item: 3 }],
    kardex: [mov(1, 100, 'E', 2), mov(1, 10, 'S', 4), mov(1, 20, 'S', 1.5), mov(2, 100, 'E', 2), mov(2, 100, 'S', 2)],
  };
  const avisos: string[] = [];
  const docs = producaoDoElevor(fontes, new Map([['7', 'Obra Exemplo']]), (a) => avisos.push(a));
  assert.deepEqual(docs['erp-producoes/1'].componentes, [{ produto: '10', quantidade: 4, custoMedio: 0 }, { produto: '20', quantidade: 1.5, custoMedio: 3 }]);
  assert.deepEqual(docs['erp-producoes/1'].pedidos, [{ pedido: '55', item: 3 }]);
  assert.deepEqual([docs['erp-producoes/2'].estoqueAtualizado, docs['erp-producoes/2'].situacao, docs['erp-producoes/3'].status], [false, 'cancelada', '0']);
  assert.equal('previsao' in docs['erp-producoes/1'], false, 'vazio não entra');
  assert.deepEqual((docs['erp-indices/producoes'].itens as Array<{ codigo: string }>).map((i) => i.codigo), ['3', '2', '1']);
  assert.deepEqual(avisos.map((a) => a.split(' ')[0]), ['1', '2']);
  assert.ok(conferirProducao(fontes, docs).every((l) => l.startsWith('ok')), conferirProducao(fontes, docs).join(' | '));
  const errado = { ...fontes, kardex: fontes.kardex.slice(1) };
  assert.ok(conferirProducao(errado, docs).some((l) => l.startsWith('DIFERENÇA')), 'a entrada do produto faltando no Kardex aparece');
});

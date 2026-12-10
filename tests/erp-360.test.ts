import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  caberNoDocumento, camposDoDocumento, cifrar, decifrar, ehSensivel, idDoDocumento, lerChave, nomeColecao, novaChave, valorRest,
} from '../tools/erp-elevor/bruto360';
import { FAMILIAS_GRUPO, LIMPEZAS, MARCAS_UNIFICADAS, gruposDoElevor, mapaDeMarcas, marcasDoElevor, unidadesDoElevor } from '../tools/erp-elevor/limpeza';
import { codigoComDigito, digitoVerificador, itemLC116, textoDoHtml } from '../tools/erp-elevor/limpezaProdutos';
import { cidadesDoElevor, cnpjValido, cpfValido, emailsDe, nascimentoLimpo, pessoasDoElevor, rgLimpo, soFuncionario, telefonesDe } from '../tools/erp-elevor/limpezaPessoas';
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

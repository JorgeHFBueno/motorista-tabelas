import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  caberNoDocumento, camposDoDocumento, cifrar, decifrar, ehSensivel, idDoDocumento, lerChave, nomeColecao, novaChave, valorRest,
} from '../tools/erp-elevor/bruto360';
import { FAMILIAS_GRUPO, LIMPEZAS, MARCAS_UNIFICADAS, gruposDoElevor, mapaDeMarcas, marcasDoElevor, unidadesDoElevor } from '../tools/erp-elevor/limpeza';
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
  assert.deepEqual(LIMPEZAS.unidades.converter([{ Cod: 1, Sigla: 'UN', Descricao: 'UNIDADE' }]), { itens: [{ sigla: 'UN', descricao: 'UNIDADE' }] });
  assert.equal(LIMPEZAS.unidades.destino, 'erp-catalogos/unidades');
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
  assert.equal(LIMPEZAS.marcas.destino, 'erp-catalogos/marcas');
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
  assert.equal(LIMPEZAS['grupos-produtos'].destino, 'erp-catalogos/grupos-produtos');
});

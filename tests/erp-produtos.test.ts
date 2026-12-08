import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caminhosDosGrupos } from '../src/features/erp/cadastros/definicoesCadastros';
import {
  comComponente, FILTROS_PADRAO, filtrarProdutos, gruposDentro, produtoDaFicha, R, usadoEm, valoresDoProduto, type EntradaProduto, type ProdutoErp,
} from '../src/features/erp/produtos/produtosRegras';

// Produtos do ERP com dados reais (The Manuscript, 01_FIRESTORE/COLECOES/erp-produtos.md): a consulta sobre o índice compacto e o
// caminho ficha → Function (valores da ficha e o produto que vai para a erpProdutoGravar).

const grupos = [
  { codigo: '16', descricao: 'VEÍCULOS', pai: '', familia: '07' }, { codigo: '18', descricao: 'FILTROS', pai: '16', familia: '07' },
  { codigo: '24', descricao: 'AR CABINE', pai: '18', familia: '07' }, { codigo: '6', descricao: 'PRÉ-FABRICADOS', pai: '', familia: '04' },
  { codigo: '10', descricao: 'PILARES', pai: '6', familia: '04' },
];
const entrada = (codigo: string, descricao: string, extra: Partial<EntradaProduto> = {}): EntradaProduto => ({
  codigo, descricao, reduzida: '', referencia: '', ncm: '', unidade: 'UN', grupo: '18', marca: '', tipo: 'uso_consumo', ativo: true, custo: 0, preco: 0, estoque: 0, ...extra,
});
const entradas = [
  entrada('71617', 'PEL 2004 - TECFIL', { marca: 'TECFIL', estoque: 3 }), entrada('38709', 'DAF 800 - WEGA', { grupo: '24', estoque: -1 }),
  entrada('35', 'CIMENTO CP V-ARI [GRANEL]', { tipo: 'insumo', grupo: '6', estoque: 1200.5 }),
  entrada('10589', 'Pilar P01', { grupo: '10', tipo: 'peca', referencia: 'SACOLÃO FRANCIELI' }), entrada('50', 'COD DISPONIVEL', { ativo: false }),
  entrada('1163', 'CALÇA UNIFORME GG', { grupo: '16', reduzida: 'Calça GG' }),
];

test('Produtos consulta: search without accents in code, description, short description and reference; exact code', () => {
  const busca = (b: string, extra = {}) => filtrarProdutos(entradas, { ...FILTROS_PADRAO, busca: b, ...extra }, grupos).map((p) => p.codigo);
  assert.deepEqual(busca(''), ['1163', '35', '38709', '71617', '10589'], 'active ones, by description');
  assert.deepEqual(busca('calca'), ['1163']);
  assert.deepEqual(busca('sacolao'), ['10589'], 'reference');
  assert.deepEqual(busca('709'), ['38709'], 'code contains in the search box');
  assert.deepEqual(filtrarProdutos(entradas, { ...FILTROS_PADRAO, codigo: '709' }, grupos), [], 'the Código filter is exact');
  assert.deepEqual(busca('', { situacao: 'inativos' }), ['50']);
  assert.equal(busca('', { situacao: 'todos' }).length, 6);
});

test('Produtos consulta: the group filter brings the groups inside it; brand and type', () => {
  assert.deepEqual([...gruposDentro(grupos, '16')].sort(), ['16', '18', '24']);
  const f = (extra: object) => filtrarProdutos(entradas, { ...FILTROS_PADRAO, ...extra }, grupos).map((p) => p.codigo);
  assert.deepEqual(f({ grupo: '18' }), ['38709', '71617']);
  assert.deepEqual(f({ grupo: '16' }), ['1163', '38709', '71617']);
  assert.deepEqual(f({ marca: 'TECFIL' }), ['71617']);
  assert.deepEqual(f({ tipo: 'peca' }), ['10589']);
});

const produto: ProdutoErp = {
  codigo: '10589', descricao: 'Pilar P01', descricaoReduzida: '', tipo: 'peca', grupo: '10', marca: '', referencia: 'OBRA X',
  unidadeVenda: 'PC', unidadeCompra: 'PC', pesoBruto: 785, pesoLiquido: 785, largura: 0.25, altura: 0.4, comprimento: 4.83, permiteVendaFracionada: false,
  ncm: '68109100', cest: '', origem: '0', observacoes: 'linha 1\nlinha 2', ativo: true, dataCadastro: '2025-10-14', custoCotacao: 1234.5, precoVenda: 0.83,
  icms: [], fornecedores: ['1672'], codigosFornecedor: [],
};
const cat = { caminhos: caminhosDosGrupos(grupos), unidades: [{ sigla: 'PC', descricao: 'PEÇA' }, { sigla: 'UN', descricao: 'UNIDADE' }] };

test('Produtos ficha: values in the ficha format and back to the same product for the Function', () => {
  const v = valoresDoProduto(produto, cat);
  assert.deepEqual([v[R.grupo], v[R.unidadeVenda], v[R.tipo], v[R.largura], v[R.custo], v[R.precoVenda], v[R.ativo], v[R.fracionada]],
    ['10 - PRÉ-FABRICADOS › PILARES', 'PC - PEÇA', 'Peça', '0,25', '1.234,5', '0,83', 'Sim', '']);
  assert.equal(v[R.origem].startsWith('0 - Nacional'), true);
  const volta = produtoDaFicha(v) as Record<string, unknown>;
  for (const campo of ['descricao', 'descricaoReduzida', 'tipo', 'grupo', 'marca', 'referencia', 'unidadeVenda', 'unidadeCompra', 'pesoBruto', 'pesoLiquido',
    'largura', 'altura', 'comprimento', 'permiteVendaFracionada', 'ncm', 'cest', 'origem', 'observacoes', 'ativo', 'custoCotacao', 'precoVenda'] as const) {
    assert.deepEqual(volta[campo], produto[campo], campo);
  }
  assert.equal('servico' in volta, false, 'no service fields: no servico');
  assert.equal('fornecedores' in volta, false, 'the lists are not sent');
});

test('Produtos ficha: new product defaults, required fields, numbers and the service block', () => {
  const novo = valoresDoProduto(null, cat);
  assert.deepEqual([novo[R.ativo], novo[R.tipo]], ['Sim', 'Outro']);
  assert.equal(produtoDaFicha(novo), 'Informe Descrição.');
  const v = { ...valoresDoProduto(produto, cat) };
  assert.equal(produtoDaFicha({ ...v, [R.unidadeCompra]: '' }), 'Informe Unidade Compra.');
  assert.equal(produtoDaFicha({ ...v, [R.pesoBruto]: 'abc' }), `${R.pesoBruto}: informe um número de 0 em diante.`);
  assert.equal(produtoDaFicha({ ...v, [R.pesoBruto]: '-1' }), `${R.pesoBruto}: informe um número de 0 em diante.`);
  assert.equal((produtoDaFicha({ ...v, [R.pesoBruto]: '' }) as Record<string, unknown>).pesoBruto, 0);
  assert.equal((produtoDaFicha({ ...v, [R.ncm]: '6810.91.00' }) as Record<string, unknown>).ncm, '68109100');
  const servico = produtoDaFicha({ ...v, [R.tipo]: 'Serviço', [R.lc116]: '07.02', [R.calcularISS]: 'Sim', [R.aliquotaISS]: '3' }) as Record<string, unknown>;
  assert.deepEqual([servico.tipo, servico.servico], ['servico', { listaLC116: '07.02', calcularISS: true, aliquotaISS: 3, cnae: '', calcularIRRF: false, aliquotaIRRF: 0, reterCSLL: false }]);
  const comServico = valoresDoProduto({ ...produto, servico: { listaLC116: '17.12', calcularISS: false, aliquotaISS: 0, cnae: '4399199', calcularIRRF: true, aliquotaIRRF: 1.5, reterCSLL: true } }, cat);
  assert.deepEqual([comServico[R.lc116], comServico[R.cnae], comServico[R.aliquotaIRRF], comServico[R.reterCSLL]], ['17.12', '4399199', '1,5', 'Sim']);
});

test('Produtos consulta: own stock sign and the component filter; where a product is used', () => {
  const f = (extra: object, formulacoes = [] as Array<{ produto: string; componentes: string[] }>) =>
    filtrarProdutos(entradas, { ...FILTROS_PADRAO, ...extra }, grupos, formulacoes).map((p) => p.codigo);
  assert.deepEqual(f({ estoque: 'positivo' }), ['35', '71617']);
  assert.deepEqual(f({ estoque: 'negativo' }), ['38709']);
  assert.deepEqual(f({ estoque: 'zerado' }), ['1163', '10589']);
  const formulacoes = [{ produto: '10589', componentes: ['35', '71617'] }, { produto: '1163', componentes: ['71617'] }];
  assert.deepEqual(f({ componente: 'cimento' }, formulacoes), ['10589'], 'by component description, without accents');
  assert.deepEqual(f({ componente: '71617' }, formulacoes), ['1163', '10589'], 'by component code');
  assert.deepEqual([...comComponente('nada disso', entradas, formulacoes)], []);
  assert.deepEqual(usadoEm('71617', formulacoes), ['10589', '1163']);
  assert.deepEqual(usadoEm('10589', formulacoes), []);
});

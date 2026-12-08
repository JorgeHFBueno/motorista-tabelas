// Cadastros base com dados reais (2026-12-08; The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md): a limpeza das 360-* (Naturezas de
// Operação, Alíquotas Interestaduais, Motivos, Mensagens, Tabelas de Preço, Fases da Obra e Vendedores) e a ida e volta entre o item do
// catálogo e a ficha de /erp/cad/:cadastro (npm run test:erp-cadastros-base).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aliquotasDoElevor, CAMPOS_NATUREZA, fasesObraDoElevor, mensagensDoElevor, motivosDoElevor, naturezasDoElevor, tabelasPrecoDoElevor, vendedoresDoElevor,
} from '../tools/erp-elevor/limpezaCadastrosBase';
import { camposDe, defDoCatalogo, filtrarCadastro, filtroInicial, itemDaFicha } from '../src/features/erp/cadastros/cadastroSimples';
import { cadastroSimples } from '../src/features/erp/cadastros/definicoesCadastros';

const linhaNatureza = (extra: Record<string, unknown> = {}) => ({
  Cod: '18', Tipo: true, Descricao: '18.VENDA  ENTREGA FUTURA', CFOPDentro: '5.922', CFOPFora: '6.922', CSTDentro: '0', CsosnDentro: '900', CSTPis: '01',
  ClassificacaoTributariaCBSIBS: '0', TipoEstoque1: '0', TipoEstoque2: '+', FormaPagamentoDinheiro: '1', FormaPagamentoBoleto: '0', EmiteNota: true,
  CodBancos: '0', CodPlanoContas: '94', FinalidadeNFe: '1', TipoFrete: '2', IndicadorPresenca: '1', ConsiderarIPI: '0', Inativo: false,
  Mensagem: 'Remessa  de bem', NFSEBaseCalculoINSS: '40', CodNaturezaOperacaoAtualizarPedidoVendaFutura: '0', ...extra,
});

test('Naturezas: each Elevor column becomes a text field (marks, CFOP digits, "0" = none, stock +/-, S/E)', () => {
  const [n] = naturezasDoElevor([linhaNatureza()]);
  assert.equal(Object.keys(n).length, Object.keys(CAMPOS_NATUREZA).length);
  assert.deepEqual([n.codigo, n.tipo, n.descricao, n.cfopDentro, n.cfopFora], ['18', 'S', '18.VENDA ENTREGA FUTURA', '5922', '6922']);
  assert.deepEqual([n.cstDentro, n.csosnDentro, n.cstPis, n.classificacaoCBSIBS], ['', '900', '01', ''], 'CST 0 is "segue o produto"');
  assert.deepEqual([n.estoqueProprio, n.estoqueFabrica, n.estoqueRetirado], ['', '+', '']);
  assert.deepEqual([n.pagaDinheiro, n.pagaBoleto, n.emiteNota, n.inativo], ['1', '', '1', '']);
  assert.deepEqual([n.banco, n.planoContas, n.naturezaPedidoVendaFutura], ['', '94', ''], 'code 0 is none');
  assert.deepEqual([n.finalidadeNFe, n.tipoFrete, n.considerarIPI, n.nfseBaseINSS, n.mensagem], ['1', '2', '0', '40', 'Remessa de bem']);
  assert.equal(naturezasDoElevor([linhaNatureza({ Tipo: false })])[0].tipo, 'E');
  assert.throws(() => naturezasDoElevor([linhaNatureza({ CodNaturezaOperacaoTransferencia: '99' })]), /natureza 99/);
  assert.throws(() => naturezasDoElevor([linhaNatureza(), linhaNatureza({ Cod: '19' })]), /descrição repetida/);
});

test('Naturezas: the ficha shows the options and the item comes back unchanged (codes from other catalogs, value out of the list kept)', () => {
  const [n] = naturezasDoElevor([linhaNatureza({ CsosnFora: '90' })]);
  const outros = { 'plano-contas': [{ codigo: '94', descricao: 'VENDAS', analitica: '1' }, { codigo: '1', descricao: 'ATIVO', analitica: '' }], 'naturezas-operacao': [n] };
  const def = defDoCatalogo(cadastroSimples('naturezas-operacao')!, [n], outros);
  const [r] = def.registros;
  assert.equal(r.valores.Tipo, 'Saída');
  assert.equal(r.valores['CSOSN Dentro do Estado'], '900 - Outros');
  assert.equal(r.valores['CSOSN Fora do Estado'], '90', 'the Elevor value outside the CSOSN table stays visible');
  assert.ok(camposDe(def).find((c) => c.rotulo === 'CSOSN Fora do Estado')!.opcoes!.includes('90'));
  assert.equal(r.valores['Plano de Contas'], '94 - VENDAS');
  assert.deepEqual(camposDe(def).find((c) => c.rotulo === 'Plano de Contas')!.opcoes, ['94 - VENDAS'], 'only analytic accounts');
  assert.deepEqual([r.valores.Fábrica, r.valores['Finalidade NFe'], r.valores['Permite Dinheiro'], r.valores['Base de Cálculo de INSS']], ['Soma', 'NFe Normal', 'Sim', '40']);
  assert.deepEqual(itemDaFicha(def, r.valores), n);
  assert.deepEqual(filtrarCadastro(def, { ...filtroInicial(def), situacao: 'sim' }).map((x) => x.id), ['18']);
  const novo = itemDaFicha(def, { ...def.novo, Descrição: 'NOVA', Fábrica: 'Diminui', 'Desconto(%)': '2,5' });
  assert.deepEqual([novo.tipo, novo.finalidadeNFe, novo.indicadorPresenca, novo.estoqueFabrica, novo.desconto, novo.emiteNota], ['S', '1', '1', '-', '2.5', '']);
});

test('Alíquotas, Motivos, Mensagens, Fases: Elevor codes; empty origin; text as it came', () => {
  const [a] = aliquotasDoElevor([{ Cod: '26', EstadoDestino: 'RS', EstadoOrigem: '', Regiao: false, AlicotaInterna: '17', AlicotaPessoaFisica: '12', AlicotaPessoaJuridica: '12', AliquotaIBS: 0.1, ConveniadoSubstituicaoTributaria: false }]);
  assert.deepEqual([a.ufOrigem, a.ufDestino, a.regiao, a.aliquotaInterna, a.aliquotaIBS, a.conveniadoST], ['', 'RS', 'S', '17', '0.1', '']);
  assert.throws(() => aliquotasDoElevor([{ Cod: '1', EstadoDestino: 'SC' }, { Cod: '2', EstadoDestino: 'SC' }]), /repetido/);
  const al = defDoCatalogo(cadastroSimples('aliquotas-interestaduais')!, [a]);
  assert.deepEqual([al.registros[0].valores.Região, al.registros[0].valores['Alíquota IBS (%)']], ['Sul/Sudeste', '0,1']);
  assert.deepEqual(itemDaFicha(al, al.registros[0].valores), a);

  const motivos = motivosDoElevor([{ Cod: '1', Descricao: 'Padrão', Tipo: '2', ObrigarObservacaoComplementar: true }, { Cod: '2', Descricao: 'Outros', Tipo: '5', PermiteDigitarMotivoManualmente: true }]);
  assert.deepEqual(motivos[0], { codigo: '1', descricao: 'Padrão', tipo: '2', digitarManualmente: '', obrigarObservacao: '1' });
  const mo = defDoCatalogo(cadastroSimples('motivos')!, motivos);
  assert.deepEqual(mo.registros.map((r) => r.valores.Tipo), ['Cancelamento Pré-Venda', 'Cancelamento Nota Fiscal']);
  assert.deepEqual(mo.registros.map((r) => itemDaFicha(mo, r.valores)), motivos);

  const [m] = mensagensDoElevor([{ Cod: '2', Descricao: 'PROD C/RPB 41,177% CFE LEI  10176/2001', Finalidade: '1', CodigoGiaVA: null }]);
  assert.deepEqual(m, { codigo: '2', descricao: 'PROD C/RPB 41,177% CFE LEI 10176/2001', finalidade: '1', giaVA: '', giaVB: '' });
  assert.equal(defDoCatalogo(cadastroSimples('mensagens')!, [m]).registros[0].valores.Finalidade, 'Configurações Fiscais');

  const fases = fasesObraDoElevor([{ Cod: '10', Descricao: '06 - MONTAGEM', Tipo: '1' }, { Cod: '8', Descricao: '00 - PRÉ-FABRICADOS', Tipo: '1' }]);
  const fa = defDoCatalogo(cadastroSimples('fases-obra')!, fases);
  assert.deepEqual(filtrarCadastro(fa, { ...filtroInicial(fa), campos: { Tipo: 'Pavimento' } }).map((r) => r.valores.Descrição), ['00 - PRÉ-FABRICADOS', '06 - MONTAGEM']);
  assert.deepEqual(fa.registros.map((r) => itemDaFicha(fa, r.valores)), fases);
});

test('Tabelas de Preço: the Elevor price bases stay out of the catalog and are fixed options of Preço Mínimo/Máximo', () => {
  const linhas = [{ Cod: '1', Descricao: 'Preço Venda', CustoOrigem: '1', Inativo: false, Percentual: '0', MesReferencia: '0', CodProdutosPrecosTipoValorMinimo: '0' },
    ...['97', '98', '99', '99998', '99999'].map((Cod) => ({ Cod, Descricao: `[Base ${Cod}]`, CustoOrigem: '2', Inativo: true }))];
  const itens = tabelasPrecoDoElevor(linhas);
  assert.deepEqual(itens.map((i) => [i.codigo, i.ativo, i.descricao, i.origem, i.mesReferencia, i.precoMinimo]), [['1', '1', 'Preço Venda', '1', '', '']]);
  const def = defDoCatalogo(cadastroSimples('tabelas-preco')!, itens);
  assert.deepEqual(camposDe(def).find((c) => c.rotulo === 'Preço Mínimo')!.opcoes!.slice(0, 2), ['1 - Preço Venda', '97 - [Custo Bruto]']);
  assert.deepEqual(itemDaFicha(def, { ...def.registros[0].valores, 'Preço Mínimo': '99 - [Custo]', 'Mês Referência': 'Março' }), { ...itens[0], precoMinimo: '99', mesReferencia: '3' });
});

test('Vendedores: only the clear columns; "." cargo and non-email become empty; empresa from the catalog', () => {
  const [v] = vendedoresDoElevor([{ Cod: '7', Descricao: 'Ana Exemplo', Email: '.', Cargo: '.', Ativo: true, NaoRealizaVendas: '0', CodEmpresas: '1', Comissao: '0', CPF: 'cifra:v1:xyz', Telefone: 'cifra:v1:abc' }]);
  assert.deepEqual(v, { codigo: '7', ativo: '1', naoRealizaVendas: '', nome: 'Ana Exemplo', nomeReduzido: '', email: '', cargo: '', empresa: '1', comissao: '0' });
  assert.equal(vendedoresDoElevor([{ Cod: '1', Descricao: 'B', Email: ' Vendas@Ledur.com.br ' }])[0].email, 'vendas@ledur.com.br');
  const def = defDoCatalogo(cadastroSimples('vendedores')!, [v], { empresas: [{ codigo: '1', descricao: 'LEDUR' }] });
  assert.equal(def.registros[0].valores.Empresa, '1 - LEDUR');
  assert.deepEqual(itemDaFicha(def, def.registros[0].valores), v);
});

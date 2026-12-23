import { orderBy, where } from 'firebase/firestore';
import { FIM_DO_MES as ATE, INICIO_DO_MES as DE } from '../diaDosDados';
import type { FiltroRel, RelatorioDef, Valores } from '../estoques/relatoriosEstoque';
import { AVISO_GRAVA, avisoCheio, buscarErp, buscarPorPeriodo, lerDocumentoErp, lerItens, lerPosicaoEstoque } from '../leituraErp';
import { PARTES_INDICE, type EntradaFormulacoes, type EntradaProduto, type ProdutoErp } from '../produtos/produtosRegras';
import { linhasDeComponentes, linhasDeConsumo, linhasDeProducoes, statusDoCatalogo, type ProducaoErp } from './producaoRegras';

// Relatórios da Produção do ERP: as definições do ERP do Samuel (producoes, a RL_Producoes do Elevor; produtos_componentes, a
// RL_ProducoesProdutosComponentes; e consumo_previsto_real, só do ERP), na tela de relatório do ERP (ErpRelatorioEstoquePage.tsx, em
// /erp/producao/relatorios/:relatorio). Desde 2026-12-23 leem os dados reais ao Gerar; as contas ficam em producaoRegras.ts.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md e 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'opcoes', catalogo: 'empresas', largura: 448 };
const GRUPO: FiltroRel = { nome: 'grupo', rotulo: 'Grupo', tipo: 'opcoes', catalogo: 'grupos-produtos', largura: 448 };
const PRODUTO: FiltroRel = { nome: 'produto', rotulo: 'Produto (código ou descrição)', tipo: 'texto', largura: 448 };
const AVISO_CUSTO = 'O custo é o que o Elevor gravou na OP; em parte das OPs antigas, foi digitado em outra unidade.';
const MAXIMO_PRODUTOS = 300;

const lerProdutos = async () => new Map((await lerItens<EntradaProduto>('erp-indices', Array.from({ length: PARTES_INDICE }, (_, n) => `produtos-${n}`))).map((p) => [p.codigo, p]));
const lerFichas = async (codigos: string[]) => (await Promise.all(codigos.map((c) => lerDocumentoErp<ProdutoErp>('erp-produtos', c)))).filter((p): p is ProdutoErp => Boolean(p));
const juntar = (...avisos: Array<string | undefined>) => avisos.filter(Boolean).join(' ') || undefined;

// ---------------- Relatório de Produções ----------------

const analitica = (f: Valores) => f.analise !== 'sintetica' && f.resumo_componentes !== 'true';
const custos = (f: Valores) => f.ocultar_custos !== 'true';
const CAMPO_PERIODO: Record<string, string> = { abertura: 'abertura', previsao: 'previsao', estoque: 'estoqueAtualizadoEm', fechamento: 'fechamento' };

const RELATORIO_PRODUCOES: RelatorioDef = {
  id: 'producoes', titulo: 'Relatório de Produções', elevor: 'RL_Producoes.aspx', aviso: AVISO_GRAVA,
  ajuda: 'Sintética junta as OPs por produto. Resumo de Componentes lista o consumo somado dos componentes das OPs filtradas. Sem período, lê todas as OPs (cerca de 1.100).',
  filtros: [
    EMPRESA,
    { nome: 'cliente', rotulo: 'Cliente (código)', tipo: 'texto', largura: 98 },
    { nome: 'pedido', rotulo: 'Pedido (código)', tipo: 'texto', largura: 98 },
    GRUPO, PRODUTO,
    { nome: 'referencia', rotulo: 'Referência', tipo: 'texto', largura: 178 },
    { nome: 'status', rotulo: 'Status', tipo: 'opcoes', catalogo: 'status-producao', largura: 192 },
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: DE, par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: ATE, par: 'periodo' },
    { nome: 'periodo', rotulo: '', tipo: 'opcoes', padrao: 'abertura', obrigatorio: true, radio: true,
      opcoes: ops(['abertura', 'Data de Abertura'], ['previsao', 'Data de Previsão'], ['estoque', 'Data Atualização Estoque'], ['fechamento', 'Data de Fechamento']) },
    { nome: 'analise', rotulo: 'Tipo Análise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
    { nome: 'resumo_componentes', rotulo: 'Resumo Componentes', tipo: 'caixa' },
    { nome: 'ocultar_custos', rotulo: 'Ocultar Custos', tipo: 'caixa' },
    { nome: 'situacao', rotulo: 'Situação', tipo: 'opcoes', padrao: 'normal', mais: true, opcoes: ops(['normal', 'Normal'], ['cancelada', 'Cancelada']) },
  ],
  colunas: [
    { nome: 'numero', rotulo: 'OP', tipo: 'inteiro', link: (l) => `/erp/producoes/${l.id}`, soSe: analitica },
    { nome: 'data_abertura', rotulo: 'Abertura', tipo: 'data', soSe: analitica },
    { nome: 'data_previsao', rotulo: 'Previsão', tipo: 'data', soSe: analitica },
    { nome: 'data_fechamento', rotulo: 'Fechamento', tipo: 'data', soSe: analitica },
    { nome: 'produto', rotulo: 'Produto' },
    { nome: 'unidade', rotulo: 'UN', soSe: (f) => f.resumo_componentes === 'true' },
    { nome: 'ops', rotulo: 'OPs', tipo: 'inteiro', total: true, soSe: (f) => f.analise === 'sintetica' && f.resumo_componentes !== 'true' },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal', total: true },
    { nome: 'status', rotulo: 'Status', soSe: analitica },
    { nome: 'pedidos', rotulo: 'Pedidos', soSe: analitica },
    { nome: 'custo', rotulo: 'Custo', tipo: 'moeda', total: true, soSe: custos },
  ],
  carregar: async (f) => {
    const [{ lista, cheio }, produtos, status] = await Promise.all([
      buscarPorPeriodo<ProducaoErp>('erp-producoes', CAMPO_PERIODO[f.periodo] ?? 'abertura', f.de, f.ate, 2000), lerProdutos(), lerItens<Record<string, unknown>>('erp-catalogos', ['status-producao']),
    ]);
    const catalogo = statusDoCatalogo(status.map((i) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')]))));
    return { linhas: linhasDeProducoes(lista, produtos, catalogo, f), aviso: juntar(avisoCheio(cheio, 2000), custos(f) ? AVISO_CUSTO : undefined) };
  },
};

// ---------------- Relatório de Produtos/Componentes ----------------

const PRODUTOS_COMPONENTES: RelatorioDef = {
  id: 'produtos-componentes', titulo: 'Relatório de Produtos/Componentes', elevor: 'RL_ProducoesProdutosComponentes.aspx', aviso: AVISO_GRAVA,
  ajuda: `Composição (fórmula padrão) de cada produto com o custo dos componentes na empresa escolhida. Escolha o grupo, o produto ou o componente: a fórmula fica no cadastro de cada produto, e o relatório lê até ${MAXIMO_PRODUTOS}. Componente: mostra só a linha desse componente em cada produto que o usa.`,
  filtros: [
    { ...EMPRESA, obrigatorio: true, padrao: '1', largura: 300 },
    GRUPO, PRODUTO,
    { nome: 'componente', rotulo: 'Componente (código ou descrição)', tipo: 'texto', largura: 448 },
    { nome: 'tipo_custo', rotulo: 'Tipo de Custo', tipo: 'opcoes', padrao: 'medio', obrigatorio: true, opcoes: ops(['medio', 'Custo Médio'], ['atual', 'Custo Atual']) },
  ],
  quebra: 'produto',
  colunas: [
    { nome: 'produto', rotulo: 'Produto' }, { nome: 'componente', rotulo: 'Componente' }, { nome: 'unidade', rotulo: 'UN' },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal' }, { nome: 'perda', rotulo: 'Perda %', tipo: 'percentual' },
    { nome: 'custo_unit', rotulo: 'Custo Unit.', tipo: 'moeda' }, { nome: 'custo', rotulo: 'Custo', tipo: 'moeda', total: true },
  ],
  carregar: async (f) => {
    if (!f.grupo && !f.produto?.trim() && !f.componente?.trim()) return { linhas: [], aviso: 'Escolha o grupo, o produto ou o componente.' };
    const [produtos, formulas, posicao] = await Promise.all([lerProdutos(), lerItens<EntradaFormulacoes>('erp-indices', ['formulacoes']), lerPosicaoEstoque()]);
    const acha = (codigo: string, busca: string) => codigo === busca || (produtos.get(codigo)?.descricao ?? '').toLowerCase().includes(busca.toLowerCase());
    const codigos = formulas.filter((x) => (!f.grupo || produtos.get(x.produto)?.grupo === f.grupo) && (!f.produto?.trim() || acha(x.produto, f.produto.trim()))
      && (!f.componente?.trim() || x.componentes.some((c) => acha(c, f.componente.trim())))).map((x) => x.produto);
    const custoMedio = new Map(posicao.filter((e) => e.tipo === '1' && e.empresa === f.empresa).map((e) => [e.produto, e.custoMedio]));
    return {
      linhas: linhasDeComponentes(await lerFichas(codigos.slice(0, MAXIMO_PRODUTOS)), produtos, custoMedio, f),
      aviso: juntar(codigos.length > MAXIMO_PRODUTOS ? `São ${codigos.length} produtos com fórmula; o relatório leu os primeiros ${MAXIMO_PRODUTOS}. Use mais filtros.` : undefined,
        f.tipo_custo === 'medio' ? 'Componente sem saldo na empresa fica sem custo médio.' : undefined),
    };
  },
};

// ---------------- Consumo Previsto × Real ----------------

const CONSUMO_PREVISTO_REAL: RelatorioDef = {
  id: 'consumo-previsto-real', titulo: 'Consumo Previsto × Real', elevor: '(só do ERP)', aviso: AVISO_GRAVA,
  ajuda: 'OPs com estoque atualizado no período (pelo fechamento): o previsto pela fórmula de hoje, com a perda, contra o que saiu do estoque. Se a fórmula mudou depois da OP, o previsto também muda.',
  filtros: [EMPRESA, { nome: 'de', rotulo: 'Fechamento', tipo: 'data', padrao: DE, par: 'ate' }, { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: ATE }],
  colunas: [
    { nome: 'componente', rotulo: 'Componente' }, { nome: 'unidade', rotulo: 'UN' }, { nome: 'previsto', rotulo: 'Previsto', tipo: 'decimal' },
    { nome: 'real', rotulo: 'Real', tipo: 'decimal' }, { nome: 'diferenca', rotulo: 'Diferença', tipo: 'decimal' },
    { nome: 'percentual', rotulo: 'Dif. %', tipo: 'percentual' }, { nome: 'valor_diferenca', rotulo: 'Valor da diferença', tipo: 'moeda', total: true },
  ],
  carregar: async (f) => {
    if (!f.de || !f.ate) return { linhas: [], aviso: 'Informe o período.' };
    const { lista } = await buscarErp<ProducaoErp>('erp-producoes', [where('fechamento', '>=', f.de), where('fechamento', '<=', f.ate), orderBy('fechamento')], 2000);
    const doFiltro = lista.filter((o) => !f.empresa || o.empresa === f.empresa);
    const feitos = [...new Set(doFiltro.map((o) => o.produto).filter((p): p is string => Boolean(p)))];
    const [produtos, fichas] = await Promise.all([lerProdutos(), lerFichas(feitos)]);
    return { linhas: linhasDeConsumo(doFiltro, new Map(fichas.map((p) => [p.codigo, p.formulacoes ?? []])), produtos), aviso: AVISO_CUSTO };
  },
};

export const RELATORIOS_PRODUCAO: RelatorioDef[] = [RELATORIO_PRODUCOES, PRODUTOS_COMPONENTES, CONSUMO_PREVISTO_REAL];
export const relatorioProducao = (id: string | undefined) => RELATORIOS_PRODUCAO.find((r) => r.id === id) ?? null;

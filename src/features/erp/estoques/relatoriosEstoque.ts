import { CATEGORIAS, EMPRESAS, FORNECEDORES, GRUPOS, hoje, MARCAS, MOVIMENTOS, PRODUTOS_EXEMPLO, TIPOS_ESTOQUE, TIPOS_PRODUTO } from './estoquesExemplo';
import { DIA_DOS_DADOS } from '../diaDosDados';

// Relatórios de Estoques do ERP: as definições do ERP do Samuel (server/src/erp/relatorios/estoque.ts, telas RL_Kardex, RL_AcertoEstoque,
// RL_GiroEstoque, RL_ProdutosSemGiro, RL_CurvaABC e RL_RelacaoNotas do Elevor, e a Posição de Estoque dele), com os filtros na ordem e nas
// larguras do Elevor. Com dados reais desde 2026-12-23: `carregar` lê ao Gerar (relatoriosEstoqueErp.ts, por import() para este arquivo
// continuar sem Firebase nos testes) e as contas ficam em relatoriosEstoqueRegras.ts. Os períodos abrem dentro do backup, e não em hoje.
// Filtro sem dado aparece desligado, como no ERP. Os tipos e as opções daqui servem também aos relatórios dos outros módulos.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type Valores = Record<string, string>;
export type FiltroRel = {
  nome: string;
  rotulo: string;
  tipo: 'empresa' | 'tipoEstoque' | 'grupo' | 'categoria' | 'marca' | 'produto' | 'fornecedor' | 'pessoa' | 'tipoProduto' | 'data' | 'opcoes'
    | 'caixa' | 'texto' | 'inteiro';
  opcoes?: Array<{ valor: string; rotulo: string }>;
  /** 'hoje', 'mais_30' (hoje + 30 dias), 'inicio_mes', 'fim_mes', 'inicio_ano' ou o valor (nas datas, AAAA-MM-DD). */
  padrao?: string;
  /** Sem "Todos" nas opções. */
  obrigatorio?: true;
  largura?: number;
  /** Filtro que vai na mesma linha (a data final ao lado da inicial). */
  par?: string;
  /** Escondido em "Mais Opções", como no Elevor. */
  mais?: true;
  /** Opções em botões de rádio mesmo quando são muitas (Análise do Contas a Pagar/Receber). */
  radio?: true;
  desabilitado?: true;
  ajuda?: string;
  /** Título da linha quando ela junta vários filtros (as caixas de Tipo Despesa/Receita): o rótulo do filtro vai antes do controle. */
  rotuloLinha?: string;
  /** Opções "código - descrição" de um catálogo real (erp-catalogos/<catalogo>; o valor é o código, ou o nome em marcas), nos relatórios com dados reais. */
  catalogo?: string;
  filtroCatalogo?: (item: Record<string, string>) => boolean;
};
export type ColunaRel = {
  nome: string;
  rotulo: string;
  tipo?: 'texto' | 'moeda' | 'decimal' | 'inteiro' | 'data' | 'percentual';
  total?: true;
  /** A tela que a célula abre ('' deixa só o texto). */
  link?: (l: LinhaRel) => string;
  soSe?: (f: Valores) => boolean;
};
export type LinhaRel = Record<string, string | number | null>;
export type RelatorioDef = {
  id: string;
  titulo: string;
  elevor: string;
  ajuda: string;
  /** Aviso no alto (padrão: o dos dados reais, com `carregar`; senão, o de demonstração). */
  aviso?: string;
  filtros: FiltroRel[];
  colunas: ColunaRel[];
  /** Coluna que agrupa as linhas, com subtotal (ou a conta que a escolhe pelos filtros). */
  quebra?: string | ((f: Valores) => string | undefined);
  /** Nomes de coluna que dependem dos filtros (os meses e anos da DRE: jan/26, 2026...), pelo nome da coluna. */
  rotulos?: (f: Valores) => Record<string, string>;
  /** As linhas a partir dos dados de exemplo (relatórios em demonstração). */
  gerar?: (f: Valores) => LinhaRel[];
  /** As linhas lidas do banco (relatórios com dados reais, 2026-12-15); `aviso` explica um limite (ex.: a leitura parou em N). */
  carregar?: (f: Valores) => Promise<{ linhas: LinhaRel[]; aviso?: string }>;
};

const resumida = (f: Valores) => f.analise !== 'detalhada';
const detalhada = (f: Valores) => f.analise === 'detalhada';
const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const ler = () => import('./relatoriosEstoqueErp');

const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'opcoes', catalogo: 'empresas', largura: 448 };
const TIPO_ESTOQUE: FiltroRel = { nome: 'tipoEstoque', rotulo: 'Tipo Estoque', tipo: 'tipoEstoque', padrao: '1', obrigatorio: true, largura: 104 };
const GRUPO: FiltroRel = { nome: 'grupo', rotulo: 'Grupo', tipo: 'opcoes', catalogo: 'grupos-produtos', largura: 448, ajuda: 'Traz também os grupos de dentro.' };
const MARCA: FiltroRel = { nome: 'marca', rotulo: 'Marca', tipo: 'opcoes', catalogo: 'marcas', largura: 248 };
const PRODUTO: FiltroRel = { nome: 'produto', rotulo: 'Produto', tipo: 'texto', largura: 448, ajuda: 'O código do produto, ou parte da descrição, da descrição reduzida ou da referência.' };
const TIPO_PRODUTO: FiltroRel = { nome: 'tipoProduto', rotulo: 'Tipo de produto', tipo: 'tipoProduto', largura: 198 };
const VENDEDOR: FiltroRel = { nome: 'vendedor', rotulo: 'Vendedor', tipo: 'opcoes', catalogo: 'vendedores', largura: 448 };
const semDado = (nome: string, rotulo: string, largura: number, ajuda: string): FiltroRel => ({ nome, rotulo, tipo: 'texto', largura, desabilitado: true, ajuda });
const CATEGORIA = semDado('categoria', 'Categoria', 128, 'O cadastro real não tem a categoria; use o Tipo de produto.');
const FORNECEDOR = semDado('fornecedor', 'Fornecedor do Produto', 448, 'O fornecedor fica na ficha do produto e não no índice que o relatório lê; este filtro não é usado.');
const SEM_NO_CADASTRO = 'O cadastro real não tem esse dado; este filtro não é usado.';
const MES_DO_BACKUP = `${DIA_DOS_DADOS.slice(0, 7)}-01`;
const ANO_DO_BACKUP = `${DIA_DOS_DADOS.slice(0, 4)}-01-01`;
const PERIODO = (de = MES_DO_BACKUP): FiltroRel[] => [
  { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: de, par: 'ate' },
  { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: DIA_DOS_DADOS },
];
const semEmpresa = (f: Valores) => !f.empresa;
const kardexDoProduto = (l: LinhaRel) => `/erp/estoques/kardex?produto=${l.produto_id}`;

/** Valor inicial do filtro (datas relativas a hoje). */
export function padraoDoFiltro(f: FiltroRel): string {
  const dia = hoje();
  const [ano, mes] = [Number(dia.slice(0, 4)), Number(dia.slice(5, 7))];
  switch (f.padrao) {
    case 'hoje': return dia;
    case 'mais_30': return new Date(Date.parse(`${dia}T12:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);
    case 'inicio_mes': return `${dia.slice(0, 7)}-01`;
    case 'fim_mes': return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
    case 'inicio_ano': return `${ano}-01-01`;
    default: return f.padrao ?? '';
  }
}

// Opções das listas de cada tipo de filtro.
export function opcoesDoFiltro(f: FiltroRel): Array<{ valor: string; rotulo: string }> {
  switch (f.tipo) {
    case 'empresa': return EMPRESAS.map((e) => ({ valor: String(e.id), rotulo: e.nome }));
    case 'tipoEstoque': return Object.entries(TIPOS_ESTOQUE).map(([valor, rotulo]) => ({ valor, rotulo }));
    case 'grupo': return GRUPOS.map((g) => ({ valor: g, rotulo: g }));
    case 'categoria': return CATEGORIAS.map((c) => ({ valor: c, rotulo: c }));
    case 'marca': return MARCAS.map((m) => ({ valor: m, rotulo: m }));
    case 'fornecedor': return FORNECEDORES.map((n) => ({ valor: n, rotulo: n }));
    case 'produto': return PRODUTOS_EXEMPLO.map((p) => ({ valor: String(p.codigo), rotulo: `${p.codigo} - ${p.descricao}` }));
    case 'pessoa': return [...new Set(MOVIMENTOS.map((m) => m.pessoa).filter(Boolean))].sort().map((n) => ({ valor: n, rotulo: n }));
    case 'tipoProduto': return Object.entries(TIPOS_PRODUTO).map(([valor, rotulo]) => ({ valor, rotulo }));
    default: return f.opcoes ?? [];
  }
}

// ---------------- os relatórios ----------------

export const RELATORIOS_ESTOQUE: RelatorioDef[] = [
  {
    id: 'acertos', titulo: 'Relação de Acertos', elevor: 'RL_AcertoEstoque',
    ajuda: 'Acertos avulsos e ajustes de contagem lançados no período, com o motivo e o código do usuário no Elevor (o acerto que confirmou o saldo tem quantidade 0); ou os produtos com saldo que não tiveram acerto no período.',
    filtros: [{ ...EMPRESA, largura: 300 }, GRUPO, PRODUTO, ...PERIODO(), TIPO_ESTOQUE,
      { nome: 'tipo', rotulo: '', tipo: 'opcoes', padrao: 'acertos', obrigatorio: true,
        opcoes: ops(['acertos', 'Acertos de estoque no período'], ['sem_acerto', 'Produtos sem acerto no período']) }],
    colunas: [
      { nome: 'data', rotulo: 'Data', tipo: 'data', soSe: (f) => f.tipo === 'acertos' }, { nome: 'codigo', rotulo: 'Cod', tipo: 'inteiro' },
      { nome: 'produto', rotulo: 'Produto', link: kardexDoProduto }, { nome: 'unidade', rotulo: 'UN' }, { nome: 'empresa', rotulo: 'Empresa', soSe: semEmpresa },
      { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal', soSe: (f) => f.tipo === 'acertos' },
      { nome: 'saldo', rotulo: 'Saldo', tipo: 'decimal' }, { nome: 'custo', rotulo: 'Custo', tipo: 'moeda' },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', total: true },
      { nome: 'origem', rotulo: 'Origem', soSe: (f) => f.tipo === 'acertos' }, { nome: 'motivo', rotulo: 'Motivo', soSe: (f) => f.tipo === 'acertos' },
      { nome: 'usuario', rotulo: 'Usuário', soSe: (f) => f.tipo === 'acertos' },
      { nome: 'ultimo_acerto', rotulo: 'Último acerto', tipo: 'data', soSe: (f) => f.tipo === 'sem_acerto' },
    ],
    carregar: async (f) => (await ler()).carregarAcertos(f),
  },
  {
    id: 'kardex', titulo: 'Relatório de Kardex', elevor: 'RL_Kardex',
    ajuda: 'Movimentos de estoque do período, com o saldo depois de cada movimento. O saldo corre por produto, empresa, tipo de estoque e cliente dono (nos tipos Fábrica e Retirado): cada um é um grupo.',
    filtros: [{ ...EMPRESA, largura: 300 }, GRUPO, PRODUTO, MARCA, ...PERIODO(), TIPO_ESTOQUE,
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'todas', obrigatorio: true, opcoes: ops(['todas', 'Todas'], ['entrada', 'Entradas'], ['saida', 'Saídas'], ['acerto', 'Acertos']) }],
    quebra: 'produto',
    colunas: [
      { nome: 'produto', rotulo: 'Produto' }, { nome: 'data', rotulo: 'Data', tipo: 'data' },
      { nome: 'origem', rotulo: 'Origem', link: (l) => (!l.origem_codigo ? '' : l.origem_tipo === 'nota' ? `/erp/notas/${l.origem_codigo}` : l.origem_tipo === 'producao' ? `/erp/producoes/${l.origem_codigo}` : '') },
      { nome: 'entrada', rotulo: 'Entrada', tipo: 'decimal', total: true }, { nome: 'saida', rotulo: 'Saída', tipo: 'decimal', total: true },
      { nome: 'saldo_apos', rotulo: 'Saldo', tipo: 'decimal' }, { nome: 'custo_medio', rotulo: 'Custo Médio', tipo: 'moeda' },
      { nome: 'pessoa', rotulo: 'Cliente/Fornecedor' }, { nome: 'motivo', rotulo: 'Observação' },
    ],
    carregar: async (f) => (await ler()).carregarKardex(f),
  },
  {
    id: 'posicao', titulo: 'Posição de Estoque (valor)', elevor: 'RL_Estoques',
    ajuda: 'Saldo atual × custo médio, por grupo. Saldo negativo entra com valor zero. Produto sem saldo, mínimo nem máximo só aparece em Zerado.',
    filtros: [EMPRESA, { ...TIPO_ESTOQUE, largura: 198 }, GRUPO, TIPO_PRODUTO,
      { nome: 'saldo', rotulo: 'Saldo', tipo: 'opcoes', padrao: 'positivo', opcoes: ops(['positivo', 'Positivo'], ['negativo', 'Negativo'], ['zero', 'Zerado']) }],
    quebra: 'grupo',
    colunas: [
      { nome: 'grupo', rotulo: 'Grupo' }, { nome: 'codigo', rotulo: 'Cod', tipo: 'inteiro' },
      { nome: 'produto', rotulo: 'Produto', link: (l) => `/erp/produtos/${l.produto_id}` }, { nome: 'unidade', rotulo: 'UN' },
      { nome: 'saldo', rotulo: 'Saldo', tipo: 'decimal' }, { nome: 'custo_medio', rotulo: 'Custo Médio', tipo: 'moeda' },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', total: true }, { nome: 'ultima_entrada', rotulo: 'Últ. entrada', tipo: 'data' },
      { nome: 'ultima_saida', rotulo: 'Últ. saída', tipo: 'data' },
    ],
    carregar: async (f) => (await ler()).carregarPosicao(f),
  },
  {
    id: 'giro', titulo: 'Giro de Estoque', elevor: 'RL_GiroEstoque',
    ajuda: 'Giro Produtos: saídas do período ÷ saldo atual, sem os acertos (giro alto = sai rápido). Compras/Vendas: só as entradas e as saídas por nota, de qualquer natureza.',
    filtros: [EMPRESA, ...PERIODO(ANO_DO_BACKUP), { ...CATEGORIA, largura: 448 }, GRUPO, MARCA, PRODUTO,
      { nome: 'analise', rotulo: 'Análise', tipo: 'opcoes', padrao: 'giro', obrigatorio: true, opcoes: ops(['giro', 'Giro Produtos'], ['compras_vendas', 'Compras/Vendas']) },
      { nome: 'ordem', rotulo: 'Ordem', tipo: 'opcoes', padrao: 'saidas', obrigatorio: true, opcoes: ops(['saidas', 'Quantidade Vendida'], ['giro', 'Giro']) },
      { ...TIPO_ESTOQUE, mais: true }, { ...TIPO_PRODUTO, mais: true }],
    colunas: [
      { nome: 'codigo', rotulo: 'Cod', tipo: 'inteiro' }, { nome: 'produto', rotulo: 'Produto', link: kardexDoProduto },
      { nome: 'unidade', rotulo: 'UN' }, { nome: 'entradas', rotulo: 'Entradas', tipo: 'decimal', total: true },
      { nome: 'saidas', rotulo: 'Saídas', tipo: 'decimal', total: true }, { nome: 'saldo', rotulo: 'Saldo atual', tipo: 'decimal' },
      { nome: 'giro', rotulo: 'Giro', tipo: 'decimal' },
    ],
    carregar: async (f) => (await ler()).carregarGiro(f),
  },
  {
    id: 'sem-giro', titulo: 'Relatório de Produtos sem Giro', elevor: 'RL_ProdutosSemGiro',
    ajuda: 'Sem Giro: produtos sem nenhuma saída desde a data inicial (capital parado), pela data da última saída que o Elevor guarda na posição. Com Giro: os que tiveram. Saldo e custo são os da posição atual.',
    filtros: [EMPRESA, CATEGORIA, GRUPO, MARCA, FORNECEDOR, PRODUTO,
      { ...PERIODO(ANO_DO_BACKUP)[0], ajuda: 'Vai sempre até o dia do backup: a posição só guarda a data da última saída.' }, { ...PERIODO()[1], desabilitado: true },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'sem', obrigatorio: true, opcoes: ops(['sem', 'Sem Giro'], ['com', 'Com Giro'], ['todos', 'Todos']) },
      { nome: 'estoque', rotulo: 'Estoque', tipo: 'opcoes', padrao: 'positivo', obrigatorio: true, opcoes: ops(['positivo', 'Positivo'], ['todos', 'Todos']) },
      { ...TIPO_ESTOQUE, mais: true }, { ...TIPO_PRODUTO, mais: true }],
    colunas: [
      { nome: 'codigo', rotulo: 'Cod', tipo: 'inteiro' }, { nome: 'produto', rotulo: 'Produto', link: kardexDoProduto },
      { nome: 'unidade', rotulo: 'UN' }, { nome: 'saldo', rotulo: 'Saldo', tipo: 'decimal' }, { nome: 'custo_medio', rotulo: 'Custo Médio', tipo: 'moeda' },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', total: true }, { nome: 'ultima_saida', rotulo: 'Última saída', tipo: 'data' },
    ],
    carregar: async (f) => (await ler()).carregarSemGiro(f),
  },
  {
    id: 'curva-abc', titulo: 'Relatório de Curva ABC', elevor: 'RL_CurvaABC',
    ajuda: 'Pelos itens das notas normais do período, pela emissão. Vendas = notas de saída com natureza de venda (mercadoria, entrega futura ou serviço); Compras = notas de entrada com natureza de compra. A = o que soma 80% do valor, B = os 15% seguintes, C = o resto. Resultados limita a quantidade de linhas.',
    filtros: [EMPRESA, ...PERIODO(ANO_DO_BACKUP),
      { nome: 'pessoa', rotulo: 'Cliente/Fornecedor', tipo: 'texto', largura: 448, ajuda: 'O código da pessoa ou parte do nome.' },
      { nome: 'tipoPessoa', rotulo: 'Tipo Pessoa', tipo: 'opcoes', opcoes: ops(['ambos', 'Ambos'], ['F', 'Física'], ['J', 'Jurídica']), padrao: 'ambos', obrigatorio: true, largura: 100 },
      semDado('atividade', 'Atividade Cliente', 84, SEM_NO_CADASTRO), semDado('atividadeFiscal', 'Atividade Fiscal Cliente', 163, 'Fica na ficha da pessoa e não no índice que o relatório lê; este filtro não é usado.'),
      semDado('categoriaCliente', 'Categoria Cliente', 448, SEM_NO_CADASTRO), semDado('regiao', 'Região', 448, SEM_NO_CADASTRO),
      { ...FORNECEDOR, rotulo: 'Fornecedor do Prod' }, VENDEDOR, semDado('gerente', 'Gerente', 448, SEM_NO_CADASTRO), { ...CATEGORIA, rotulo: 'Categoria Produto' }, GRUPO, MARCA, PRODUTO,
      semDado('similaridade', 'Grupo Similaridade', 464, SEM_NO_CADASTRO),
      { nome: 'resultados', rotulo: 'Resultados', tipo: 'inteiro', largura: 59 },
      { nome: 'dados', rotulo: 'Dados', tipo: 'opcoes', padrao: 'vendas', obrigatorio: true, opcoes: ops(['vendas', 'Vendas'], ['compras', 'Compras']) },
      { nome: 'analise', rotulo: 'Análise', tipo: 'opcoes', padrao: 'produto', obrigatorio: true, opcoes: ops(['cliente', 'Cliente'], ['produto', 'Produto'], ['grupo', 'Grupo de Produtos']) },
    ],
    colunas: [
      { nome: 'classe', rotulo: 'Classe' }, { nome: 'nome', rotulo: 'Cliente / Produto / Grupo' }, { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal' },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', total: true }, { nome: 'percentual', rotulo: '% do total', tipo: 'percentual' },
      { nome: 'acumulado', rotulo: '% acumulado', tipo: 'percentual' },
    ],
    carregar: async (f) => (await ler()).carregarCurvaAbc(f),
  },
  {
    id: 'notas', titulo: 'Relatório Relação de Notas', elevor: 'RL_RelacaoNotas',
    ajuda: 'Notas de entrada e de saída do período, pela emissão (na entrada, a do fornecedor). Detalhada lista os itens de cada nota. Compras e Vendas seguem o Tipo da Operação da natureza; desmarque uma para tirá-la.',
    filtros: [EMPRESA,
      { nome: 'cliente', rotulo: 'Cliente', tipo: 'texto', largura: 448, ajuda: 'O código da pessoa ou parte do nome (cliente ou fornecedor).' },
      ...PERIODO(), { ...VENDEDOR, largura: 299 },
      semDado('usuario', 'Usuário', 159, 'A nota importada não traz o usuário do Elevor.'),
      { nome: 'transportador', rotulo: 'Transportador', tipo: 'texto', largura: 541 },
      { nome: 'placa', rotulo: 'Placa', tipo: 'texto', largura: 100 },
      { nome: 'numero', rotulo: 'Número NF', tipo: 'texto', largura: 100 },
      { nome: 'serie', rotulo: 'Série NF', tipo: 'texto', largura: 50 },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'T', obrigatorio: true, opcoes: ops(['T', 'Todas'], ['E', 'Entrada'], ['S', 'Saída']) },
      { nome: 'analise', rotulo: 'Análise', tipo: 'opcoes', padrao: 'resumida', obrigatorio: true, opcoes: ops(['resumida', 'Resumida'], ['detalhada', 'Detalhada']) },
      { nome: 'planoContas', rotulo: 'Mostrar Plano de Contas', tipo: 'caixa' },
      { nome: 'mostrarMensagem', rotulo: 'Mostrar Mensagem da Nota', tipo: 'caixa' },
      { nome: 'transporte', rotulo: 'Mostrar Dados de Transporte', tipo: 'caixa' },
      { nome: 'natureza', rotulo: 'Naturezas', tipo: 'opcoes', catalogo: 'naturezas-operacao', largura: 448 },
      { nome: 'compras', rotulo: 'Compras', tipo: 'caixa', padrao: 'true' },
      { nome: 'vendas', rotulo: 'Vendas', tipo: 'caixa', padrao: 'true' },
      { nome: 'situacao', rotulo: 'Situação', tipo: 'opcoes', padrao: 'normal', mais: true, opcoes: ops(['normal', 'Normais'], ['cancelada', 'Canceladas'], ['denegada', 'Denegadas']) },
    ],
    quebra: (f) => (f.analise === 'detalhada' ? 'nota' : undefined),
    colunas: [
      { nome: 'nota', rotulo: 'Nota', soSe: detalhada },
      { nome: 'emissao', rotulo: 'Emissão', tipo: 'data', soSe: resumida },
      { nome: 'numero', rotulo: 'Número', tipo: 'inteiro', link: (l) => `/erp/notas/${l.codigo}`, soSe: resumida },
      { nome: 'serie', rotulo: 'Série', soSe: resumida },
      { nome: 'tipo', rotulo: 'Tipo', soSe: resumida },
      { nome: 'pessoa', rotulo: 'Cliente/Fornecedor', soSe: resumida },
      { nome: 'natureza', rotulo: 'Natureza', soSe: resumida },
      { nome: 'plano', rotulo: 'Plano de Contas', soSe: (f) => resumida(f) && f.planoContas === 'true' },
      { nome: 'transportador', rotulo: 'Transportador', soSe: (f) => resumida(f) && f.transporte === 'true' },
      { nome: 'placa', rotulo: 'Placa', soSe: (f) => resumida(f) && f.transporte === 'true' },
      { nome: 'produto', rotulo: 'Produto', soSe: detalhada },
      { nome: 'quantidade', rotulo: 'Qtd', tipo: 'decimal', soSe: detalhada },
      { nome: 'unitario', rotulo: 'Valor Uni.', tipo: 'moeda', soSe: detalhada },
      { nome: 'produtos', rotulo: 'Produtos', tipo: 'moeda', total: true },
      { nome: 'ipi', rotulo: 'IPI', tipo: 'moeda', total: true },
      { nome: 'icms', rotulo: 'ICMS', tipo: 'moeda', total: true },
      { nome: 'frete', rotulo: 'Frete', tipo: 'moeda', total: true, soSe: resumida },
      { nome: 'total', rotulo: 'Total', tipo: 'moeda', total: true },
      { nome: 'mensagem', rotulo: 'Mensagem', soSe: (f) => resumida(f) && f.mostrarMensagem === 'true' },
    ],
    carregar: async (f) => (await ler()).carregarNotas(f),
  },
];

export const relatorioEstoque = (id: string | undefined) => RELATORIOS_ESTOQUE.find((r) => r.id === id) ?? null;

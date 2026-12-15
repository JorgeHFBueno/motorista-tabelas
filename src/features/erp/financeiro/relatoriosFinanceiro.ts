import type { FiltroRel, RelatorioDef, Valores } from '../estoques/relatoriosEstoque';
import { analiseDespesasReceitas, CAIXAS_TIPO, CENTROS_GERENCIAL, dre, PLANOS_GERENCIAL, rotulosDre } from '../gerencial/gerencialExemplo';

// Relatórios gerenciais do Financeiro em demonstração (2026-12-02): DRE Financeiro e Análise de Despesas e Receitas, o dre e o
// analise_despesas_receitas do ERP do Samuel (relatorios/financeiro.ts), sobre a base de gerencialExemplo.ts. Os outros relatórios do
// Financeiro são reais desde 2026-12-15 (relatoriosFinanceiroErp.ts, que junta os dois daqui à lista). Estes esperam a estrutura da DRE
// do Elevor, que vem com a Contabilidade. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const lista = (itens: string[]) => itens.map((i) => ({ valor: i, rotulo: i }));
const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'empresa', largura: 448 };

// ---------------- Gerencial (2026-12-02): DRE Financeiro e Análise de Despesas e Receitas ----------------
// O dre e o analise_despesas_receitas do ERP do Samuel (relatorios/financeiro.ts), sobre a base de gerencialExemplo.ts.
const REGIME: FiltroRel = { nome: 'regime', rotulo: 'Regime', tipo: 'opcoes', padrao: 'caixa', obrigatorio: true, opcoes: ops(['caixa', 'Caixa (pela baixa)'], ['competencia', 'Competência (pelo título)']) };
const CENTRO_G: FiltroRel = { nome: 'centro', rotulo: 'Centro de Custo', tipo: 'opcoes', opcoes: lista(CENTROS_GERENCIAL), largura: 448 };
const AVISO_GERENCIAL = 'Demonstração: a conta roda sobre os títulos, o banco e as projeções de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
const agrupamento = (...valores: string[]) => (f: Valores) => valores.includes(f.agrupamento);

export const RELATORIOS_GERENCIAIS: RelatorioDef[] = [{
  id: 'dre', titulo: 'DRE Financeiro', elevor: 'RL_DREFinanceiro.aspx', aviso: AVISO_GERENCIAL,
  ajuda: 'Caixa = o que foi pago/recebido (baixas) e lançado direto no banco; competência = os títulos pelo mês de competência (na demonstração, a emissão). '
    + 'Transferências não entram. Contas marcadas "Não listar na Análise" ficam fora. Por Mês mostra até 12 meses; Comparativo põe o mesmo período do ano anterior ao lado.',
  filtros: [
    EMPRESA,
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_ano', par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes', par: 'sem_lancamento' },
    { nome: 'sem_lancamento', rotulo: 'Mostrar Contas sem Lançamento', tipo: 'caixa' },
    CENTRO_G,
    { nome: 'pagina', rotulo: 'Página', tipo: 'inteiro', largura: 48, desabilitado: true,
      ajuda: 'No Elevor é o número da primeira página na impressão (livro). O ERP imprime pelo navegador, que numera as páginas sozinho; este campo não é usado.' },
    { nome: 'agrupamento', rotulo: 'Agrupamento', tipo: 'opcoes', padrao: 'mes', obrigatorio: true, opcoes: ops(['periodo', 'Período'], ['mes', 'Por Mês'], ['ano', 'Por Ano'], ['comparativo', 'Comparativo']) },
    { ...REGIME, mais: true },
  ],
  quebra: 'grupo',
  rotulos: rotulosDre,
  colunas: [
    { nome: 'grupo', rotulo: 'Grupo' }, { nome: 'conta', rotulo: 'Conta' },
    ...Array.from({ length: 12 }, (_, i) => ({ nome: `m${i + 1}`, rotulo: `mês ${i + 1}`, tipo: 'moeda' as const, total: true as const, soSe: agrupamento('mes') })),
    ...Array.from({ length: 5 }, (_, i) => ({ nome: `a${i + 1}`, rotulo: `ano ${i + 1}`, tipo: 'moeda' as const, total: true as const, soSe: agrupamento('ano') })),
    { nome: 'anterior', rotulo: 'Ano anterior', tipo: 'moeda', total: true, soSe: agrupamento('comparativo') },
    { nome: 'total', rotulo: 'Total', tipo: 'moeda', total: true },
    { nome: 'variacao', rotulo: 'Variação %', tipo: 'percentual', soSe: agrupamento('comparativo') },
  ],
  gerar: dre,
}, {
  id: 'analise-despesas-receitas', titulo: 'Análise de Despesas e Receitas', elevor: 'GR_AnaliseDespesasReceitas.aspx', aviso: AVISO_GERENCIAL,
  ajuda: 'Realizado = pago/recebido (caixa) ou pela competência do título. Projetado = títulos ainda em aberto e projeções, pelo vencimento. Sintética junta por tipo de despesa/receita do plano de contas.',
  filtros: [
    EMPRESA,
    { nome: 'plano', rotulo: 'Plano Contas', tipo: 'opcoes', opcoes: PLANOS_GERENCIAL, largura: 448 },
    { ...CENTRO_G, rotulo: 'Centros de Custo' },
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_ano', par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'hoje' },
    { nome: 'analise', rotulo: 'Análise', tipo: 'opcoes', padrao: 'realizado', obrigatorio: true, opcoes: ops(['projetado', 'Projetado'], ['realizado', 'Realizado'], ['ambas', 'Ambas']) },
    { nome: 'tipo_analise', rotulo: 'Tipo Analise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
    { ...REGIME, opcoes: ops(['caixa', 'Caixa'], ['competencia', 'Competência']) },
    { nome: 'tipo_conta', rotulo: 'Tipo Conta', tipo: 'opcoes', padrao: 'ambas', obrigatorio: true, opcoes: ops(['despesas', 'Despesas'], ['receitas', 'Receitas'], ['ambas', 'Ambas']) },
    // Tipo Despesa/Receita: as caixas numa linha só (cada uma puxa a seguinte), todas marcadas ao abrir.
    ...CAIXAS_TIPO.map(([nome, rotulo], i): FiltroRel => ({ nome, rotulo, tipo: 'caixa', padrao: 'true', par: CAIXAS_TIPO[i + 1]?.[0], rotuloLinha: i ? undefined : 'Tipo Despesa/Receita',
      ajuda: nome === 'td_despesa' ? 'Contas com o tipo "Despesa" no plano de contas do ERP (o Elevor não tem esta caixa).' : undefined })),
    { nome: 'agrupar_subcentros', rotulo: 'Agrupar por Sub Centro de Custos', tipo: 'caixa' },
    { nome: 'por', rotulo: 'Agrupar por', tipo: 'opcoes', mais: true, opcoes: ops(['conta', 'Plano de contas'], ['centro', 'Centro de custo'], ['pessoa', 'Cliente/Fornecedor']) },
  ],
  colunas: [
    { nome: 'item', rotulo: 'Item' }, { nome: 'receitas', rotulo: 'Receitas', tipo: 'moeda', total: true }, { nome: 'despesas', rotulo: 'Despesas', tipo: 'moeda', total: true },
    { nome: 'resultado', rotulo: 'Resultado', tipo: 'moeda', total: true }, { nome: 'participacao', rotulo: '% das despesas', tipo: 'percentual' },
  ],
  gerar: analiseDespesasReceitas,
}];

// Gestão › Dashboard financeiro (2026-12-03; The Manuscript, 03_APLICACAO_WEB/23_DASHBOARD_FINANCEIRO.md): o que a tela faz com a
// resposta das Functions dashboardFinanceiro, dashboardHistoricoObra e dashboardSql (functions/dashboardFinanceiroDominio.ts). Veio das
// abas Dashboard e Auditoria do /MKI do ledur-dashboard-financeiro (public/js/mki/), com as mesmas regras de tela. Sem Firebase:
// testado em tests/dashboard-financeiro.test.ts.

export type Metricas = { receita: number; custos: number; contribuicao: number; margemPercentual: number | null };
export type Conta = { conta: string; contaDescricao: string; valor: number; mensal: Array<{ anoMes: string; valor: number }> };
export type Classificacao = Metricas & { classificacao: string; mensal: Array<Metricas & { anoMes: string }>; contas?: Conta[]; contasTruncadas?: boolean; quantidadeContas?: number };
export type Filtros = { codEmpresa: string | null; codObra: string | null; classificacao: string | null; crt: string | null };
export type Regime = 'competencia' | 'caixa';

export type QueryAuditoria = {
  alias: string; status: string; queryCode: number; executedAt: string; durationMs: number; rowCount: number;
  parameters: Record<string, string>; fields: string[];
  catalog: {
    title: string; purpose: string; sourceFile: string; parameters: readonly string[]; tables: readonly string[]; outputFields: readonly string[];
    dashboardUsedFields: readonly string[]; dashboardUses: readonly string[];
    aggregationRules: { requiredFlags?: Record<string, string>; receita?: string; custos?: string; ignoredClasses?: readonly string[]; tributos?: string; reconciliacao?: string };
  };
};
export type Auditoria = {
  source: string; service: string; periodo: { inicio: string; fim: string }; executedAt: string; totalDurationMs: number; note: string;
  postProcessingFilters: Filtros; filterCoverage: Record<keyof Filtros, readonly string[]>; queries: QueryAuditoria[];
  indicatorOrigins: ReadonlyArray<{ indicator: string; query: string; fields: readonly string[] }>;
};

export type Dashboard = {
  periodo: { inicio: string; fim: string };
  resumo: { competencia: Metricas; caixa: Metricas; divergencia: { receita: number; custos: number; contribuicao: number } };
  obras: Array<{ codObra: string; obra: string; competencia: Metricas; caixa: Metricas }>;
  mensal: Array<{ anoMes: string; competencia: Metricas; caixa: Metricas }>;
  empresas: Array<{ codEmpresa: string; empresa: string; competencia: Metricas; caixa: Metricas }>;
  classificacoes: Record<Regime, Classificacao[]>;
  tributos: {
    receitaBrutaServico: number; qtdNotas: number; totalTributos: number;
    porTributo: Array<{ tributo: string; retido: number; proprio: number; total: number }>;
    porEmpresa: Array<{ codEmpresa: string; empresa: string; receitaBrutaServico: number; qtdNotas: number; totalTributos: number }>;
  };
  reconciliacao: {
    totalMovimentado: number; totalDashboard: number; totalExcluido: number; qtdLancamentos: number; qtdLancamentosDashboard: number; qtdLancamentosExcluidos: number;
    porMotivo: Array<{ motivo: string; entraNoDashboard: boolean; valor: number; qtdLancamentos: number }>;
  };
  filtros: {
    aplicados: Filtros;
    opcoes: { empresas: Array<{ codEmpresa: string; empresa: string }>; obras: Array<{ codObra: string; obra: string }>; classificacoes: string[]; regimesTributarios: Array<{ crt: string; regimeTributario: string }> };
    cobertura: Record<keyof Filtros, readonly string[]>;
  };
  meta: { linhas: Record<string, number>; linhasFiltradas: Record<string, number>; obras: number; empresas: number };
  comContas: boolean;
  auditoria: Auditoria | null;
};
export type Historico = { codObra: string; obra: string; periodo: { inicio: string; fim: string }; resumo: Metricas; mensal: Array<Metricas & { anoMes: string }>; classificacoes: Classificacao[]; linhas: number };
export type SqlVersionado = { alias: string; title: string; sourceFile: string; note: string; sql: string };

export const SEM_FILTROS: Filtros = { codEmpresa: null, codObra: null, classificacao: null, crt: null };
export const ROTULO_FILTRO: Record<keyof Filtros, string> = { codEmpresa: 'Empresa', codObra: 'Obra', classificacao: 'Classificação', crt: 'Regime tributário' };
export const ROTULO_QUERY: Record<string, string> = { caixa: 'Caixa', competencia: 'Competência', impostos: 'Impostos', reconciliacao: 'Reconciliação' };
export const MAX_DIAS = 365;
export const HISTORICO_MAX_DIAS = 1830;

/** Padrão: do primeiro dia de 5 meses atrás até o fim do mês corrente (o do painel de lá). */
export function periodoPadrao(hoje: string) {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7)) - 1;
  return { inicio: new Date(Date.UTC(ano, mes - 5, 1)).toISOString().slice(0, 10), fim: new Date(Date.UTC(ano, mes + 1, 0)).toISOString().slice(0, 10) };
}
export const hojeIso = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(0, 10);

export function erroDoPeriodo(inicio: string, fim: string, maxDias = MAX_DIAS): string | null {
  const ok = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
  if (!ok(inicio) || !ok(fim)) return 'Preencha as duas datas.';
  if (inicio > fim) return 'O início precisa ser antes do fim.';
  if ((Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000 > maxDias) return maxDias >= 1000 ? `O período vai até ${maxDias} dias.` : 'O período vai até 1 ano.';
  return null;
}

/** Nome de cada filtro aplicado (pelas opções da resposta), ou "Todos". */
export function rotulosDosFiltros(d: Dashboard): Record<keyof Filtros, string> {
  const f = d.filtros.aplicados;
  const o = d.filtros.opcoes;
  return {
    codEmpresa: f.codEmpresa ? o.empresas.find((x) => x.codEmpresa === f.codEmpresa)?.empresa || f.codEmpresa : 'Todos',
    codObra: f.codObra ? o.obras.find((x) => x.codObra === f.codObra)?.obra || f.codObra : 'Todos',
    classificacao: f.classificacao ?? 'Todos',
    crt: f.crt ? o.regimesTributarios.find((x) => x.crt === f.crt)?.regimeTributario || f.crt : 'Todos',
  };
}
export const temFiltro = (f: Filtros) => Object.values(f).some((v) => v !== null);

/** Visão executiva: obras no azul e no vermelho, a drenagem (soma das negativas) e o que ficou fora do resultado. */
export function executivo(d: Dashboard) {
  const vermelho = d.obras.filter((o) => o.competencia.contribuicao < 0);
  const azul = d.obras.filter((o) => o.competencia.contribuicao > 0);
  const fora = d.reconciliacao.porMotivo.filter((m) => !m.entraNoDashboard);
  const maior = fora.reduce<typeof fora[number] | null>((a, m) => (Math.abs(m.valor) > Math.abs(a?.valor ?? 0) ? m : a), null);
  return { azul: azul.length, vermelho: vermelho.length, drenagem: vermelho.reduce((s, o) => s + o.competencia.contribuicao, 0), excluido: d.reconciliacao.totalExcluido, maiorMotivo: maior?.motivo ?? null };
}

/** Obra sem receita não tem margem: consumindo custo, é o pior caso (topo); sem consumo, vai para o fim. Da pior para a melhor. */
export const chaveMargem = (m: Metricas) => (m.margemPercentual !== null ? m.margemPercentual : m.contribuicao < 0 ? -Infinity : Infinity);
export const rankingDeObras = (obras: Dashboard['obras']) => [...obras].sort((a, b) => chaveMargem(a.competencia) - chaveMargem(b.competencia));

/** Custos por categoria de um regime (só as com custo), do maior para o menor. */
export function custosPorCategoria(d: Dashboard, regime: Regime) {
  return d.classificacoes[regime].filter((c) => c.custos > 0)
    .map((c) => ({ classificacao: c.classificacao || '(sem classificação)', custos: c.custos, mensal: c.mensal.map((m) => ({ anoMes: m.anoMes, valor: m.custos })), contas: c.contas ?? null, contasTruncadas: Boolean(c.contasTruncadas), quantidadeContas: c.quantidadeContas ?? 0 }))
    .sort((a, b) => b.custos - a.custos);
}

/** Aviso de cobertura: filtros escolhidos que não valem para tributos ou para a reconciliação. */
export function avisoDeCobertura(f: Filtros, secao: 'tributos' | 'reconciliacao'): string | null {
  if (secao === 'tributos') return f.codObra || f.classificacao ? 'Obra e Classificação não se aplicam a tributos: valores filtrados por período, empresa e regime tributário.' : null;
  return f.codObra || f.classificacao || f.crt ? 'A reconciliação é filtrada só por período e empresa: os demais filtros não existem nessa consulta.' : null;
}

/** Regras de agregação do catálogo, em frases. */
export function regrasEmTexto(r: QueryAuditoria['catalog']['aggregationRules']) {
  const itens: string[] = [];
  if (r.requiredFlags?.entra_no_resultado) itens.push(`entra_no_resultado = ${r.requiredFlags.entra_no_resultado}`);
  if (r.requiredFlags?.escopo) itens.push(`escopo = ${r.requiredFlags.escopo}`);
  if (r.receita) itens.push(`Receitas: ${r.receita}`);
  if (r.custos) itens.push(`Custos: ${r.custos}`);
  if (r.tributos) itens.push(`Tributos: ${r.tributos}`);
  if (r.reconciliacao) itens.push(`Reconciliação: ${r.reconciliacao}`);
  if (r.ignoredClasses?.length) itens.push(`Classes ignoradas: ${r.ignoredClasses.join(', ')}`);
  return itens;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const curto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const inteiroFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
export const moeda = (v: number) => brl.format(v);
export const compacto = (v: number) => curto.format(v);
export const inteiro = (v: number) => inteiroFmt.format(v);
export const percentual = (p: number | null) => (p === null ? '—' : `${(p * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
export const mesRotulo = (anoMes: string) => `${anoMes.slice(5, 7)}/${anoMes.slice(2, 4)}`;
export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const dataHora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));

export function mensagemDeErro(error: unknown): string {
  const code = String((error as { code?: unknown })?.code ?? '').replace(/^functions\//, '');
  const message = String((error as { message?: unknown })?.message ?? '');
  if (code === 'permission-denied' && message.startsWith('ERP_')) return 'O ERP recusou a consulta. Avise o responsável pelo sistema.';
  if (code === 'permission-denied') return 'Você não tem acesso a esta consulta.';
  if (code === 'invalid-argument') return message || 'Período ou filtros inválidos.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'O ERP não respondeu a tempo. Tente de novo em instantes.';
  if (code === 'unauthenticated') return 'Sua sessão expirou. Entre de novo.';
  return 'Não foi possível consultar o ERP. Tente de novo; se continuar, avise o responsável pelo sistema.';
}

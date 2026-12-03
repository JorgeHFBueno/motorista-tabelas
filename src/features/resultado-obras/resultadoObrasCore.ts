// Gestão › Resultado por obra (2026-12-03; The Manuscript, 03_APLICACAO_WEB/22_RESULTADO_POR_OBRA.md): o que a tela faz com a
// resposta das Functions resultadoObras e resultadoObrasNotas (functions/resultadoObrasDominio.ts). Veio do Painel de Obras do
// ledur-dashboard-financeiro (public/js/painel/), com as mesmas regras de tela. Sem Firebase: testado em tests/resultado-obras.test.ts.

export type Metricas = { receita: number; custos: number; contribuicao: number; margemPercentual: number | null };
export type Conta = { conta: string; contaDescricao: string; valor: number; mensal: Array<{ anoMes: string; valor: number }> };
export type Classificacao = Metricas & {
  classificacao: string;
  mensal: Array<Metricas & { anoMes: string }>;
  contas?: Conta[]; contasTruncadas?: boolean; quantidadeContas?: number;
};
export type Obra = { codObra: string; obra: string; competencia: Metricas; caixa: Metricas };
export type Resultado = {
  periodo: { inicio: string; fim: string };
  filtros: { codEmpresa: string | null; codObra: string | null };
  resumo: { competencia: Metricas; caixa: Metricas };
  obras: Obra[];
  mensal: Array<{ anoMes: string; competencia: Metricas; caixa: Metricas }>;
  classificacoes: Classificacao[];
  empresas: Array<{ codEmpresa: string; empresa: string }>;
  comContas: boolean;
};
export type NotasObra = { codObra: string; conta: string; periodo: { inicio: string; fim: string }; notas: Array<{ numero: string; data: string; valor: number }>; quantidade: number; limite: number; truncado: boolean };
export type Tipo = 'receita' | 'custo';

export const MAX_DIAS = 365;

/** Padrão do painel: do primeiro dia de 5 meses atrás até o fim do mês corrente. */
export function periodoPadrao(hoje: string) {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7)) - 1;
  const inicio = new Date(Date.UTC(ano, mes - 5, 1)).toISOString().slice(0, 10);
  const fim = new Date(Date.UTC(ano, mes + 1, 0)).toISOString().slice(0, 10);
  return { inicio, fim };
}
export const hojeIso = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(0, 10);

export function erroDoPeriodo(inicio: string, fim: string): string | null {
  const ok = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
  if (!ok(inicio) || !ok(fim)) return 'Preencha as duas datas.';
  if (inicio > fim) return 'O início precisa ser antes do fim.';
  if ((Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000 > MAX_DIAS) return 'O período vai até 1 ano.';
  return null;
}

/** Obra sem receita não tem margem: se consome custo vai para o pior extremo; se não consome nada, para o melhor. */
export const chaveMargem = (m: Metricas) => (m.margemPercentual !== null ? m.margemPercentual : m.contribuicao < 0 ? -Infinity : Infinity);

/** As 3 piores e as 2 melhores margens, sem repetir obra quando há poucas (as demais ficam no seletor). */
export function recorteDeMargens(obras: Obra[]) {
  const ordem = [...obras].sort((a, b) => chaveMargem(a.competencia) - chaveMargem(b.competencia));
  const piores = ordem.slice(0, 3);
  const melhores = ordem.slice(3).slice(-2).reverse();
  return { melhores, piores, fora: obras.length - piores.length - melhores.length };
}

/** Obras do seletor: da melhor margem para a pior. */
export const obrasPorMargem = (obras: Obra[]) => [...obras].sort((a, b) => chaveMargem(b.competencia) - chaveMargem(a.competencia));

/** Categorias de receita ou de custo (cada classificação já separa os dois lados), do maior valor para o menor. */
export function categorias(classificacoes: Classificacao[], tipo: Tipo) {
  return classificacoes
    .map((c) => ({
      classificacao: c.classificacao || '(sem classificação)',
      valor: tipo === 'receita' ? c.receita : c.custos,
      mensal: c.mensal.map((m) => ({ anoMes: m.anoMes, valor: tipo === 'receita' ? m.receita : m.custos })),
      contas: c.contas ?? [], contasTruncadas: Boolean(c.contasTruncadas), quantidadeContas: c.quantidadeContas ?? 0,
    }))
    .filter((c) => c.valor > 0)
    .sort((a, b) => b.valor - a.valor);
}
export type Categoria = ReturnType<typeof categorias>[number];

/** Indicadores do histórico: total, meses com movimento, mês do pico e a concentração no pico. */
export function resumoHistorico(meses: Array<{ anoMes: string; valor: number }>) {
  const total = meses.reduce((s, m) => s + m.valor, 0);
  const pico = meses.reduce((a, b) => (b.valor > a.valor ? b : a), meses[0]);
  return { total, comMovimento: meses.filter((m) => m.valor > 0).length, pico, concentracao: total ? pico.valor / total : 0 };
}

/** Primeiro e último dia do mês AAAA-MM. */
export function periodoDoMes(anoMes: string) {
  const ultimo = new Date(Date.UTC(Number(anoMes.slice(0, 4)), Number(anoMes.slice(5, 7)), 0)).getUTCDate();
  return { inicio: `${anoMes}-01`, fim: `${anoMes}-${String(ultimo).padStart(2, '0')}` };
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const curto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
export const moeda = (v: number) => brl.format(v);
export const compacto = (v: number) => curto.format(v);
export const percentual = (p: number | null) => (p === null ? '—' : `${(p * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
export const mesRotulo = (anoMes: string) => `${anoMes.slice(5, 7)}/${anoMes.slice(2, 4)}`;
export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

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

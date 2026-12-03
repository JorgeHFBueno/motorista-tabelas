// Gestão › Faturamento (2026-12-03; The Manuscript, 03_APLICACAO_WEB/20_FATURAMENTO.md): o que a tela precisa saber da
// resposta das Functions faturamentoResumo e faturamentoNotas (functions/faturamentoDominio.ts), rótulos e formatação.
// Veio da aba Faturamento do /MKI do ledur-dashboard-financeiro, com os mesmos textos. Sem Firebase: testado em
// tests/faturamento.test.ts.

export const CATEGORIAS_RECEITA = ['SERVICO_PRIVADO', 'SERVICO_MUNICIPIO', 'VENDA_PRODUTO', 'ALUGUEL'] as const;
export type CategoriaReceita = (typeof CATEGORIAS_RECEITA)[number];
type PorCategoria = Record<CategoriaReceita, number>;

export type ResumoFaturamento = {
  periodo: { inicio: string; fim: string };
  resumo: { receitaBruta: number; qtdDocumentos: number; intercompany: number; fora: number };
  mensal: Array<{ anoMes: string; total: number; porCategoria: PorCategoria }>;
  trimestral: Array<{ trimestre: string; total: number }>;
  porCategoria: Array<{ categoria: CategoriaReceita; valor: number; participacao: number | null }>;
  porEmpresa: Array<{ codEmpresa: string; empresa: string; receitaBruta: number; participacao: number | null; intercompany: number; porCategoria: PorCategoria }>;
  intercompany: { total: number; porEmpresa: Array<{ codEmpresa: string; empresa: string; valor: number }> };
  fora: Array<{ categoria: string; valor: number; qtdDocumentos: number }>;
  clientes: null | {
    quantidade: number;
    itens: Array<{ codCliente: string | null; cliente: string; valor: number; participacao: number | null }>;
    demais: { quantidade: number; valor: number; participacao: number | null };
  };
};

export type NotasFaturamento = {
  codEmpresa: string | null;
  periodo: { inicio: string; fim: string };
  notas: Array<{ numero: string; data: string; codEmpresa: string; cliente: string; valor: number; situacao: string; categoria: string }>;
  quantidade: number;
  limite: number;
  truncado: boolean;
};

export const MAX_DIAS_TOTAIS = 365;
export const MAX_DIAS_NOTAS = 30;

export const ROTULO: Record<string, string> = {
  SERVICO_PRIVADO: 'Serviços para clientes privados',
  SERVICO_MUNICIPIO: 'Serviços para municípios',
  VENDA_PRODUTO: 'Venda de produtos',
  ALUGUEL: 'Aluguéis',
  REMESSA_CANTEIRO: 'Remessa para canteiro',
  REMESSA_ENTREGA_FUTURA: 'Remessa de entrega futura',
  NOTA_CANCELADA: 'Notas canceladas',
  VENDA_IMOBILIZADO: 'Venda de ativo imobilizado',
  VENDA_GERENCIAL: 'Venda gerencial',
  TRANSFERENCIA_ENTRE_EMPRESAS: 'Transferência entre empresas',
};
export const ROTULO_CURTO: Record<CategoriaReceita, string> = {
  SERVICO_PRIVADO: 'Serviços, privados',
  SERVICO_MUNICIPIO: 'Serviços, municípios',
  VENDA_PRODUTO: 'Venda de produtos',
  ALUGUEL: 'Aluguéis',
};
/** Cor de cada tipo: variáveis --fat-* de faturamento.css (paleta validada no claro e no escuro). */
export const COR: Record<CategoriaReceita, string> = {
  SERVICO_PRIVADO: 'var(--fat-privado)',
  SERVICO_MUNICIPIO: 'var(--fat-municipio)',
  VENDA_PRODUTO: 'var(--fat-produto)',
  ALUGUEL: 'var(--fat-aluguel)',
};
export const POR_QUE_FORA: Record<string, string> = {
  REMESSA_CANTEIRO: 'Natureza 32. Material que sai para a própria obra; a nota vai para a própria empresa e não é venda.',
  REMESSA_ENTREGA_FUTURA: 'Natureza 19. A receita entra na nota de faturamento (natureza 18), não na remessa.',
  NOTA_CANCELADA: 'Cancelada no ERP.',
  VENDA_IMOBILIZADO: 'Natureza 53. Venda de equipamento do ativo: é ganho de capital, não receita da atividade.',
  VENDA_GERENCIAL: 'Natureza 25. Fica fora do faturamento, como pedido pelo Financeiro.',
  TRANSFERENCIA_ENTRE_EMPRESAS: 'Natureza 17. Material passado de uma empresa do grupo para outra; não é venda a terceiros.',
};
// O que ficou fora em dois grupos; motivo novo cai no segundo.
const FORA_NAO_VENDA = ['REMESSA_CANTEIRO', 'TRANSFERENCIA_ENTRE_EMPRESAS', 'REMESSA_ENTREGA_FUTURA'];
// Nome curto das empresas do grupo pelo código do ERP360; o nome completo fica na dica e na tabela.
const EMPRESA_CURTA: Record<string, string> = { 1: 'Márcia', 2: 'Ledur', 3: 'Artebase' };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const curto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const inteiro = new Intl.NumberFormat('pt-BR');

export const moeda = (v: number) => brl.format(v);
export const compacto = (v: number) => curto.format(v);
export const reaisCurto = (v: number) => (v === 0 ? 'R$ 0' : `R$ ${curto.format(v)}`);
export const quantidade = (v: number) => inteiro.format(v);
export const percentual = (p: number | null) => (p === null ? '—' : `${(p * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const mesLongo = (anoMes: string) => `${MESES[Number(anoMes.slice(5, 7)) - 1]} de ${anoMes.slice(0, 4)}`;
/** "jan", ou "jan/26" quando o período cruza o ano. */
export const mesCurto = (anoMes: string, comAno: boolean) => `${MESES[Number(anoMes.slice(5, 7)) - 1].slice(0, 3)}${comAno ? `/${anoMes.slice(2, 4)}` : ''}`;
export const trimestreRotulo = (t: string) => `${t.slice(6)}º tri/${t.slice(2, 4)}`;
export const empresaCurta = (codEmpresa: string, nome: string) => EMPRESA_CURTA[codEmpresa] ?? (nome || codEmpresa);
export const rotulo = (categoria: string) => ROTULO[categoria] ?? categoria;

/** Hoje em Brasília (UTC-3, sem horário de verão), AAAA-MM-DD. */
export const hojeIso = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
/** Totais: do início do ano até hoje. Notas: do início do mês até hoje. */
export const periodoPadrao = (hoje: string) => ({ inicio: `${hoje.slice(0, 4)}-01-01`, fim: hoje });
export const periodoNotasPadrao = (hoje: string) => ({ inicio: `${hoje.slice(0, 7)}-01`, fim: hoje });

/** Mensagem do que está errado no período, ou null quando vale (as Functions conferem de novo). */
export function erroDoPeriodo(inicio: string, fim: string, maxDias: number): string | null {
  const ok = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
  if (!ok(inicio) || !ok(fim)) return 'Preencha as duas datas.';
  if (inicio > fim) return 'O início precisa ser antes do fim.';
  const dias = (Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000;
  if (dias > maxDias) return maxDias >= 365 ? 'O período vai até 1 ano.' : `O período vai até ${maxDias + 1} dias.`;
  return null;
}

/** Escala com 4 ou 5 linhas em valores redondos (1, 2, 2,5 ou 5 × 10ⁿ). */
export function escalaRedonda(max: number): number[] {
  const alvo = Math.max(1, max);
  const magnitude = 10 ** Math.floor(Math.log10(alvo / 4));
  const passo = [1, 2, 2.5, 5, 10].map((f) => f * magnitude).find((p) => p * 4 >= alvo)!;
  const linhas: number[] = [];
  for (let v = 0; v < alvo + passo * 0.001; v += passo) linhas.push(v);
  if (linhas[linhas.length - 1] < alvo) linhas.push(linhas[linhas.length - 1] + passo);
  return linhas;
}

/** O que ficou fora nos dois grupos da tela, só os motivos com documento ou valor. */
export function foraEmGrupos(fora: ResumoFaturamento['fora']) {
  const com = fora.filter((f) => f.valor !== 0 || f.qtdDocumentos > 0);
  return [
    { titulo: 'Não é venda', nota: 'Material que vai para a obra ou passa de uma empresa do grupo para outra.', itens: com.filter((f) => FORA_NAO_VENDA.includes(f.categoria)) },
    { titulo: 'Venda que não conta', nota: 'Notas de venda canceladas ou que não são receita da atividade.', itens: com.filter((f) => !FORA_NAO_VENDA.includes(f.categoria)) },
  ];
}

/** Texto da falha de uma Function para quem usa a tela. */
export function mensagemDeErro(error: unknown): string {
  const code = String((error as { code?: unknown })?.code ?? '').replace(/^functions\//, '');
  const message = String((error as { message?: unknown })?.message ?? '');
  if (code === 'permission-denied' && message.startsWith('ERP_')) return 'O ERP recusou a consulta. Avise o responsável pelo sistema.';
  if (code === 'permission-denied') return 'Você não tem acesso a esta consulta.';
  if (code === 'invalid-argument') return message || 'Período inválido.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'O ERP não respondeu a tempo. Tente de novo em instantes.';
  if (code === 'unauthenticated') return 'Sua sessão expirou. Entre de novo.';
  return 'Não foi possível consultar o faturamento no ERP. Tente de novo; se continuar, avise o responsável pelo sistema.';
}

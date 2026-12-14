// Bancos/Caixa do ERP com dados reais (Módulo 2 — Financeiro, parte 3, 2026-12-11): as regras puras de /erp/bancos, sem Firebase,
// para os testes. O movimento vive em erp-movimentos (do recibo, pela baixa; do lançamento manual e da transferência, pela Function
// erpMovimentoGravar) e o saldo de fim de mês de cada conta em erp-saldos/{conta} (escolha C). O extrato de uma conta lê o saldo do
// mês anterior e os movimentos do mês do começo do período até o fim, e monta o saldo linha a linha. The Manuscript,
// 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md ("Projeto do banco do Financeiro") e 01_FIRESTORE/COLECOES/erp-financeiro.md.
import { lerValor } from './titulosRegras';

export type MesSaldo = { entradas: number; saidas: number; saldo: number };
export type Saldos = Record<string, MesSaldo>;
export type MovimentoErp = {
  codigo: string; conta: string; empresa: string; data: string; natureza: 'E' | 'S'; valor: number; historico: string; documento: string;
  pessoa: string; nomePessoa: string; origem: { tipo: 'recibo' | 'lancamento' | 'transferencia' | 'cheque' | 'adiantamento' | 'nota'; codigo: string };
  rateio: Array<{ plano: string; centro: string; subcentro: string; valor: number }>; /** O código da conciliação (parte 4), ou null. */ conciliacao: string | null;
  /** O que o recibo pagou: cada título e o líquido dele. */ baixas?: Array<{ titulo: string; valor: number }>;
  saldoInicial?: boolean; contrapartida?: { conta: string; movimento: string };
};

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
/** O valor com sinal: a entrada soma, a saída tira. */
export const comSinal = (m: Pick<MovimentoErp, 'natureza' | 'valor'>) => (m.natureza === 'E' ? m.valor : -m.valor);
/** O mês anterior (AAAA-MM). */
export const mesAnterior = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
};
/** O saldo no fim do mês: o do mês, ou o do último mês anterior com movimento; 0 se a conta não tinha movimento até lá. */
export function saldoNoFimDe(meses: Saldos, mes: string): number {
  const ultimo = Object.keys(meses).filter((m) => m <= mes).sort().pop();
  return ultimo ? meses[ultimo].saldo : 0;
}

export type FiltroExtrato = {
  empresa: string; conta: string; de: string; ate: string; pessoa: string; plano: string; centro: string; texto: string; valorDe: string; valorAte: string;
  tipo: 'entrada' | 'saida' | 'ambos';
};
export const filtroExtratoVazio = (hoje: string): FiltroExtrato => ({
  empresa: '', conta: '', de: `${hoje.slice(0, 8)}01`, ate: hoje, pessoa: '', plano: '', centro: '', texto: '', valorDe: '', valorAte: '', tipo: 'ambos',
});
/** "Mais Opções" em uso: o saldo linha a linha só faz sentido com todos os movimentos da conta. */
export const temFiltroExtra = (f: FiltroExtrato) => Boolean(f.pessoa || f.plano || f.centro || f.texto.trim() || f.valorDe || f.valorAte || f.tipo !== 'ambos');

/** O período a buscar no banco: com a conta, do dia 1 do mês do "de" (para o saldo anterior) até o "até". */
export function buscaDoExtrato(f: FiltroExtrato): { conta: string; de: string; ate: string } | string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.de) || !/^\d{4}-\d{2}-\d{2}$/.test(f.ate)) return 'Informe o período.';
  if (f.de > f.ate) return 'O começo do período é depois do fim.';
  if (!f.conta && Date.parse(f.ate) - Date.parse(f.de) > 92 * 86_400_000) return 'Sem banco escolhido, o período vai até 3 meses.';
  return { conta: f.conta, de: f.conta ? `${f.de.slice(0, 8)}01` : f.de, ate: f.ate };
}

export type LinhaExtrato = MovimentoErp & { saldo: number };
export type Extrato = { linhas: LinhaExtrato[]; comSaldo: boolean; saldoAnterior: number; saldoFinal: number; total: number };

/** O extrato: os movimentos do período que passam nos filtros, por data; com a conta e sem filtro extra, o saldo linha a linha. */
export function montarExtrato(movimentos: MovimentoErp[], f: FiltroExtrato, meses: Saldos): Extrato {
  const ordem = [...movimentos].sort((a, b) => a.data.localeCompare(b.data) || Number(a.codigo) - Number(b.codigo));
  const texto = f.texto.trim().toUpperCase();
  const valorDe = f.valorDe ? lerValor(f.valorDe) : NaN, valorAte = f.valorAte ? lerValor(f.valorAte) : NaN;
  const passa = (m: MovimentoErp) => m.data >= f.de && m.data <= f.ate && (!f.conta || m.conta === f.conta) && (!f.empresa || m.empresa === f.empresa)
    && (!f.pessoa || m.pessoa === f.pessoa) && (!f.plano || m.rateio.some((l) => l.plano === f.plano)) && (!f.centro || m.rateio.some((l) => l.centro === f.centro))
    && (!texto || `${m.historico} ${m.documento}`.toUpperCase().includes(texto)) && (Number.isNaN(valorDe) || m.valor >= valorDe)
    && (Number.isNaN(valorAte) || m.valor <= valorAte) && (f.tipo === 'ambos' || (f.tipo === 'entrada') === (m.natureza === 'E'));
  const comSaldo = Boolean(f.conta) && !temFiltroExtra(f);
  const saldoAnterior = comSaldo
    ? r2(saldoNoFimDe(meses, mesAnterior(f.de.slice(0, 7))) + ordem.filter((m) => m.conta === f.conta && m.data < f.de).reduce((s, m) => s + comSinal(m), 0))
    : 0;
  let saldo = saldoAnterior;
  const linhas = ordem.filter(passa).map((m) => { saldo = r2(saldo + comSinal(m)); return { ...m, saldo }; });
  return { linhas, comSaldo, saldoAnterior, saldoFinal: saldo, total: r2(linhas.reduce((s, m) => s + comSinal(m), 0)) };
}

export type FormLancamento = {
  conta: string; data: string; natureza: 'E' | 'S'; valor: string; historico: string; documento: string; plano: string; centro: string; subcentro: string; saldoInicial: boolean;
};
/** O pedido do lançamento manual para a Function (que confere de novo), ou a mensagem do primeiro problema. */
export function pedidoLancamento(f: FormLancamento, hoje: string): Record<string, unknown> | string {
  const valor = lerValor(f.valor);
  if (!f.conta) return 'Escolha a conta.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) return 'Informe a data.';
  if (f.data > hoje) return 'A data não pode ser depois de hoje.';
  if (!(valor > 0)) return 'Informe o valor.';
  if (!f.historico.trim()) return 'Informe o histórico.';
  if (!f.saldoInicial && !f.plano) return 'Escolha o plano de contas.';
  const sem = f.saldoInicial;
  return {
    tipo: 'lancamento', conta: f.conta, data: f.data, natureza: f.natureza, valor, historico: f.historico.trim(), documento: f.documento.trim(),
    plano: sem ? '' : f.plano, centro: sem ? '' : f.centro, subcentro: sem ? '' : f.subcentro, saldoInicial: f.saldoInicial,
  };
}

export type FormTransferencia = { data: string; valor: string; origem: string; destino: string; documento: string; historico: string };
/** O pedido da transferência para a Function, ou a mensagem do primeiro problema. */
export function pedidoTransferencia(f: FormTransferencia, hoje: string): Record<string, unknown> | string {
  const valor = lerValor(f.valor);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) return 'Informe a data.';
  if (f.data > hoje) return 'A data não pode ser depois de hoje.';
  if (!(valor > 0)) return 'Informe o valor.';
  if (!f.origem || !f.destino) return 'Escolha as duas contas.';
  if (f.origem === f.destino) return 'A origem e o destino são a mesma conta.';
  if (!f.historico.trim()) return 'Informe o histórico.';
  return { tipo: 'transferencia', data: f.data, valor, origem: f.origem, destino: f.destino, documento: f.documento.trim(), historico: f.historico.trim() };
}

/** A aba Saldos: o saldo de cada conta no fim do mês escolhido e o último mês com movimento até ele. */
export function saldosDasContas(contas: Array<Record<string, string>>, saldos: Record<string, Saldos>, mes: string) {
  return contas.map((c) => {
    const meses = saldos[c.codigo] ?? {};
    const ultimo = Object.keys(meses).filter((m) => m <= mes).sort().pop() ?? '';
    return { codigo: c.codigo, descricao: c.descricao ?? '', empresa: c.empresa ?? '', ativo: c.ativo === '1', ultimoMes: ultimo, saldo: saldoNoFimDe(meses, mes) };
  }).filter((l) => l.ativo || l.saldo !== 0 || l.ultimoMes);
}

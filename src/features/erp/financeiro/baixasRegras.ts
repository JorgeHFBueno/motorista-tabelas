// Baixas do ERP com dados reais (Módulo 2 — Financeiro, parte 2, 2026-12-10): as regras puras das telas /erp/baixa e
// /erp/exclusao-baixas, sem Firebase, para os testes. A baixa é um recibo (erp-recibos) gravado pela Function erpBaixar, que confere
// de novo e grava, na mesma transação, as baixas nos títulos, um movimento no banco pelo líquido (escolha B) e o saldo da conta; a
// erpBaixaExcluir desfaz o recibo inteiro. The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md ("Projeto do banco do Financeiro")
// e 01_FIRESTORE/COLECOES/erp-financeiro.md.
import { lerValor, valorCampo, type TituloErp } from './titulosRegras';

export type ItemRecibo = {
  titulo: string; numero: string; sequencia: number; parcelas: number; pessoa: string; nomePessoa: string; vencimento: string;
  valor: number; juros: number; multa: number; desconto: number; liquido: number;
};
export type ReciboErp = {
  codigo: string; tipo: 'P' | 'R'; empresa: string; conta: string; data: string; meio: string; historico: string; pessoas: string[]; titulos: string[];
  baixas: ItemRecibo[]; valor: number; juros: number; multa: number; desconto: number; total: number; movimento: string; situacao: string;
};

/** Uma linha da baixa na tela: o título e os valores digitados. */
export type LinhaBaixa = { titulo: TituloErp; valor: string; juros: string; multa: string; desconto: string };
export const linhaDaBaixa = (t: TituloErp): LinhaBaixa => ({ titulo: t, valor: valorCampo(t.saldo), juros: '', multa: '', desconto: '' });

const n = (t: string) => (t.trim() ? lerValor(t) : 0);
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
/** O líquido da linha: principal + juros + multa − desconto (NaN se algum valor não é número). */
export const liquidoDaLinha = (l: LinhaBaixa) => r2(n(l.valor) + n(l.juros) + n(l.multa) - n(l.desconto));

/** Os títulos que podem ir juntos num recibo: abertos, do mesmo tipo e da mesma empresa. Devolve a mensagem do problema ou ''. */
export function problemaDosTitulos(titulos: TituloErp[]): string {
  if (!titulos.length) return 'Nenhum título em aberto para baixar.';
  const fechado = titulos.find((t) => t.cancelamento || !(t.saldo > 0.005));
  if (fechado) return `O título ${fechado.numero}/${fechado.sequencia} não está em aberto.`;
  if (new Set(titulos.map((t) => t.tipo)).size > 1) return 'Um recibo paga só títulos a pagar ou só títulos a receber.';
  if (new Set(titulos.map((t) => t.empresa)).size > 1) return 'Um recibo baixa títulos de uma empresa só.';
  return '';
}

/** O pedido para a Function a partir da tela, ou a mensagem do primeiro problema (a Function confere de novo). */
export function pedidoDaBaixa(cab: { conta: string; data: string; meio: string; historico: string }, linhas: LinhaBaixa[], hoje: string):
  Record<string, unknown> | string {
  if (!cab.conta) return 'Escolha a conta (banco ou caixa).';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cab.data)) return 'Informe a data.';
  if (cab.data > hoje) return 'A data da baixa não pode ser depois de hoje.';
  const itens = [];
  for (const l of linhas) {
    const rotulo = `${l.titulo.numero}/${l.titulo.sequencia}`;
    const valor = n(l.valor), juros = n(l.juros), multa = n(l.multa), desconto = n(l.desconto);
    if (!(valor > 0)) return `Informe o valor do título ${rotulo}.`;
    if (valor > l.titulo.saldo + 0.005) return `O valor do título ${rotulo} passa do saldo (${valorCampo(l.titulo.saldo)}).`;
    if ([juros, multa, desconto].some((v) => !(v >= 0))) return `Juros, multa e descontos do título ${rotulo}: valores de 0 para cima.`;
    if (liquidoDaLinha(l) < 0) return `O desconto do título ${rotulo} passa do valor pago.`;
    itens.push({ titulo: l.titulo.codigo, valor, juros, multa, desconto });
  }
  if (!(linhas.reduce((s, l) => s + liquidoDaLinha(l), 0) > 0)) return 'O total do recibo precisa ser maior que zero.';
  return { conta: cab.conta, data: cab.data, meio: cab.meio, historico: cab.historico.trim(), itens };
}

/** Uma linha da Exclusão de Baixas: uma baixa (título) de um recibo. */
export type LinhaExclusao = ItemRecibo & { recibo: string; tipo: 'P' | 'R'; empresa: string; conta: string; data: string; historico: string; totalRecibo: number; outras: number };
export type FiltroExclusao = { tipo: 'P' | 'R'; empresa: string; pessoa: string; numero: string; sequencia: string; data: string; pagamento: string; conta: string };
export const FILTRO_EXCLUSAO: FiltroExclusao = { tipo: 'P', empresa: '', pessoa: '', numero: '', sequencia: '', data: '', pagamento: '', conta: '' };

/** A busca no banco: pelo número do pagamento (recibo), pela data ou pela pessoa; sem nenhum dos três, a mensagem. */
export function buscaDaExclusao(f: FiltroExclusao): { por: 'recibo' | 'data' | 'pessoa'; valor: string } | string {
  if (f.pagamento.trim()) return /^\d+$/.test(f.pagamento.trim()) ? { por: 'recibo', valor: f.pagamento.trim() } : 'Pagamento: o número do recibo.';
  if (f.data) return { por: 'data', valor: f.data };
  if (f.pessoa) return { por: 'pessoa', valor: f.pessoa };
  return 'Informe o pagamento, a data ou o cliente/fornecedor.';
}

/** As linhas da Exclusão: cada baixa dos recibos achados que passa nos outros filtros, por data e recibo. */
export function linhasDaExclusao(recibos: ReciboErp[], f: FiltroExclusao): LinhaExclusao[] {
  const numero = f.numero.trim().toUpperCase();
  return recibos
    .filter((r) => r.tipo === f.tipo && (!f.empresa || r.empresa === f.empresa) && (!f.conta || r.conta === f.conta) && (!f.data || r.data === f.data))
    .flatMap((r) => r.baixas.map((b) => ({ ...b, recibo: r.codigo, tipo: r.tipo, empresa: r.empresa, conta: r.conta, data: r.data, historico: r.historico, totalRecibo: r.total, outras: r.baixas.length - 1 })))
    .filter((b) => (!f.pessoa || b.pessoa === f.pessoa) && (!numero || b.numero.includes(numero)) && (!f.sequencia || String(b.sequencia) === f.sequencia.trim()))
    .sort((a, b) => b.data.localeCompare(a.data) || Number(b.recibo) - Number(a.recibo) || a.numero.localeCompare(b.numero) || a.sequencia - b.sequencia);
}

// ---------------- Consulta de Recibos (/erp/recibos) com dados reais (2026-12-15) ----------------
// O recibo de erp-recibos como a consulta e a impressão o leem: os que vieram do Elevor têm também o número dele, o motivo do
// cancelamento e o adiantamento (o recibo do adiantamento não tem baixa: o dinheiro entrou ou saiu na criação dele).

export type ReciboConsulta = ReciboErp & { numero?: string; motivoCancelamento?: string; adiantamento?: string };
export type FiltroRecibos = { empresa: string; pessoa: string; de: string; ate: string; numero: string; titulo: string; tipo: '' | 'P' | 'R' | 'A'; situacao: '' | 'N' | 'C' };
export const TIPOS_RECIBO = [{ valor: '' as const, rotulo: 'Todos' }, { valor: 'P' as const, rotulo: 'Pagar' }, { valor: 'R' as const, rotulo: 'Receber' },
  { valor: 'A' as const, rotulo: 'Adiantamento' }];
export const SITUACOES_RECIBO = [{ valor: 'N' as const, rotulo: 'Normal' }, { valor: 'C' as const, rotulo: 'Cancelados' }, { valor: '' as const, rotulo: 'Todos' }];

const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Abre nos últimos 30 dias, como o ERP do Samuel; só os normais. */
export const filtroRecibos = (hoje: string): FiltroRecibos => ({ empresa: '', pessoa: '', de: somarDias(hoje, -30), ate: hoje, numero: '', titulo: '', tipo: '', situacao: 'N' });

export type BuscaRecibos = { por: 'numero'; valor: string } | { por: 'pessoa'; valor: string } | { por: 'periodo'; de: string; ate: string };
/** A busca no banco: pelo número do recibo, senão pela pessoa, senão pelo período (sem fim = daí em diante; a leitura para nos 1.000
 * mais novos); os outros campos filtram o resultado. */
export function buscaDosRecibos(f: FiltroRecibos): BuscaRecibos | string {
  const numero = f.numero.trim();
  if (numero) return /^\d+$/.test(numero) ? { por: 'numero', valor: numero } : 'Número Recibo: só números.';
  if (f.pessoa) return { por: 'pessoa', valor: f.pessoa };
  if (!f.de) return 'Informe o período, o cliente ou o número do recibo.';
  const ate = f.ate || '9999-12-31';
  if (ate < f.de) return 'Período: o fim vem antes do começo.';
  return { por: 'periodo', de: f.de, ate };
}

/** Os recibos achados que passam nos filtros, o mais novo primeiro. Pelo número, só o número vale (o período não esconde o recibo). */
export function filtrarRecibosErp(recibos: ReciboConsulta[], f: FiltroRecibos): ReciboConsulta[] {
  const titulo = f.titulo.trim().toUpperCase();
  const numero = f.numero.trim();
  return recibos
    .filter((r) => (numero ? r.codigo === numero || r.numero === numero : (!f.empresa || r.empresa === f.empresa) && (!f.situacao || r.situacao === f.situacao)
      && (!f.tipo || (f.tipo === 'A' ? Boolean(r.adiantamento) : r.tipo === f.tipo && !r.adiantamento))
      && (!f.de || r.data >= f.de) && (!f.ate || r.data <= f.ate) && (!f.pessoa || r.pessoas.includes(f.pessoa))
      && (!titulo || r.baixas.some((b) => b.numero.toUpperCase().includes(titulo)))))
    .sort((a, b) => b.data.localeCompare(a.data) || Number(b.codigo) - Number(a.codigo));
}

/** O número que se mostra: o do Elevor nos que vieram de lá; o código nos novos. */
export const numeroDoRecibo = (r: Pick<ReciboConsulta, 'codigo' | 'numero'>) => r.numero || r.codigo;

/** Quem recebeu ou pagou: das baixas (com o nome gravado nelas), ou da lista de pessoas do recibo, com o nome pelo cadastro. */
export function pessoasDoRecibo(r: Pick<ReciboErp, 'baixas' | 'pessoas'>, nomeDe: (codigo: string) => string): Array<{ codigo: string; nome: string }> {
  const vistas = new Map<string, string>();
  for (const b of r.baixas) if (!vistas.has(b.pessoa)) vistas.set(b.pessoa, b.nomePessoa);
  for (const p of r.pessoas) if (!vistas.has(p)) vistas.set(p, nomeDe(p));
  return [...vistas].map(([codigo, nome]) => ({ codigo, nome: nome || nomeDe(codigo) }));
}

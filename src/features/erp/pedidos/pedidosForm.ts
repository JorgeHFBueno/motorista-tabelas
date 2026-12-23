import { hoje, lerNumero } from '../estoques/estoquesExemplo';
import { r2, r4 } from '../estoques/estoquesRegras';
import { codigoDaPessoa } from '../notas/notasRegras';
import type { ProducaoErp } from '../producao/producaoRegras';
import { totaisDoPedido, type ItemPedidoErp, type PedidoErp } from './pedidosErp';

// O formulário do pedido (Novo, Alterar e Copiar; 2026-12-23) sem Firebase, para os testes (tests/erp-pedidos-real.test.ts): o documento vira
// textos de campo e volta como o que a Function erpPedidoGravar espera, que confere tudo de novo. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

export type FaseForm = { pavimento: string; fase: string; subfase: string; quantidade: string; entregue: number };
export type ItemForm = {
  chave: string; item?: number; produto: string; quantidade: string; entregue: number; valorUnitario: string; desconto: string; dataEntrega: string; observacao: string; formulacao: string;
  fases: FaseForm[]; aberto?: boolean;
  /** O total gravado, que vale enquanto o preço não muda (o Elevor arredondava alguns de outro jeito). */
  gravado?: { quantidade: number; valorUnitario: number; desconto: number; total: number };
};
/** `linha` é a posição da forma de pagamento no pedido gravado: a Function guarda dela o que a tela não mostra. */
export type PagamentoForm = { chave: string; linha?: number; forma: string; vencimento: string; banco: string; condicao: string; observacao: string; valor: string; presa: boolean };
export const CABECALHO_VAZIO = {
  empresa: '', tipo: 'V', status: '', data: '', dataEntrega: '', cliente: '', vendedor: '', natureza: '', centro: '', subcentro: '', numeroOrigem: '', consumidorFinal: '', desconto: '', acrescimo: '',
  frete: '', observacoes: '', observacoesAdicionais: '', descontoPontualidade: '', forma: '', condicao: '', banco: '', tipoEntrega: '0', transportador: '', modalidadeFrete: '9', placa: '', ufPlaca: '',
  volumesQuantidade: '', sequenciaEntrega: '', volumesNumeracao: '', dataSaida: '', horaSaida: '', volumesEspecie: '',
};
export type CabecalhoForm = typeof CABECALHO_VAZIO;
export type FormPedidoErp = { cab: CabecalhoForm; itens: ItemForm[]; pagamentos: PagamentoForm[] };

let seq = 0;
export const novaChave = () => `p${++seq}`;
export const paraCampo = (v: number | undefined, casas = 4) => (v ? v.toLocaleString('pt-BR', { maximumFractionDigits: casas, useGrouping: false }) : '');
/** O número de um campo: vazio vale zero; o que não é número, NaN. */
export const doCampo = (t: string) => (t.trim() ? lerNumero(t) ?? NaN : 0);
const valor = (t: string) => { const v = doCampo(t); return Number.isNaN(v) ? 0 : v; };
/** Centavos, com a mesma conta da Function: 3 × 10,555 − 0,67 dá 31,00. */
const dinheiro = (v: number) => r2(Math.round(v * 1e6) / 1e6);

export const formVazio = (empresa: string, status: string): FormPedidoErp => ({ cab: { ...CABECALHO_VAZIO, empresa, status, data: hoje() }, itens: [], pagamentos: [] });

/** O pedido nos campos. A cópia é um pedido novo, de hoje: sem as entregas, sem as datas de entrega e de saída e sem a sequência. */
export function formDoPedido(p: PedidoErp, copia = false): FormPedidoErp {
  const cab = { ...CABECALHO_VAZIO };
  for (const k of Object.keys(cab) as Array<keyof CabecalhoForm>) {
    const v = (p as unknown as Record<string, unknown>)[k];
    if (typeof v === 'string') cab[k] = v;
    else if (typeof v === 'number') cab[k] = paraCampo(v);
  }
  cab.acrescimo = paraCampo(totaisDoPedido(p).acrescimo, 2);
  cab.modalidadeFrete = p.modalidadeFrete ?? '';
  if (copia) Object.assign(cab, { data: hoje(), dataEntrega: '', dataSaida: '', horaSaida: '', sequenciaEntrega: '' });
  return {
    cab,
    itens: (p.itens ?? []).map((i) => ({
      chave: novaChave(), ...(copia ? {} : { item: i.item }), produto: i.produto, quantidade: paraCampo(i.quantidade), entregue: copia ? 0 : i.entregue ?? 0, valorUnitario: paraCampo(i.valorUnitario, 6),
      desconto: paraCampo(i.desconto, 2), dataEntrega: copia ? '' : i.dataEntrega ?? '', observacao: i.observacao ?? '', formulacao: i.formulacao ?? '',
      fases: (i.fases ?? []).map((f) => ({ pavimento: f.pavimento ?? '', fase: f.fase ?? '', subfase: f.subfase ?? '', quantidade: paraCampo(f.quantidade), entregue: copia ? 0 : f.entregue ?? 0 })),
      ...(copia ? {} : { gravado: { quantidade: i.quantidade, valorUnitario: i.valorUnitario, desconto: i.desconto ?? 0, total: i.valorTotal } }),
    })),
    pagamentos: (p.pagamentos ?? []).filter((g) => !copia || !['6'].includes(g.forma)).map((g, k) => ({
      chave: novaChave(), ...(copia ? {} : { linha: k }), forma: g.forma, vencimento: copia ? '' : g.vencimento ?? '', banco: g.banco ?? '', condicao: g.condicao ?? '', observacao: g.observacao ?? '',
      valor: paraCampo(g.valor, 2), presa: !copia && Boolean(g.titulo || g.adiantamento),
    })),
  };
}

export function totalDoItem(i: Pick<ItemForm, 'quantidade' | 'valorUnitario' | 'desconto' | 'gravado'>): number {
  const [q, u, d] = [valor(i.quantidade), valor(i.valorUnitario), valor(i.desconto)];
  const g = i.gravado;
  return g && Math.abs(g.quantidade - q) < 1e-6 && Math.abs(g.valorUnitario - u) < 1e-6 && Math.abs(g.desconto - d) < 1e-6 ? g.total : dinheiro(q * u - d);
}
export function totaisDoForm(f: FormPedidoErp) {
  const produtos = r2(f.itens.reduce((s, i) => s + totalDoItem(i), 0));
  const total = r2(produtos - valor(f.cab.desconto) + valor(f.cab.acrescimo) + valor(f.cab.frete));
  return { produtos, total, pagamentos: r2(f.pagamentos.reduce((s, g) => s + valor(g.valor), 0)) };
}

const VALORES: Array<[keyof CabecalhoForm, string]> = [
  ['desconto', 'Desconto'], ['acrescimo', 'Acréscimo'], ['frete', 'Valor Frete'], ['descontoPontualidade', 'Desconto Pontualidade'], ['volumesQuantidade', 'Quantidade Volumes'],
  ['sequenciaEntrega', 'Sequencia Entrega'],
];
/** O que vai para a Function; um texto diz o campo com número inválido, que a Function não teria como perceber. */
export function paraGravar(f: FormPedidoErp, codigo?: string): Record<string, unknown> | string {
  const cab: Record<string, unknown> = { ...f.cab, cliente: codigoDaPessoa(f.cab.cliente) };
  for (const [k, rotulo] of VALORES) {
    const v = doCampo(f.cab[k]);
    if (Number.isNaN(v)) return `${rotulo}: número inválido.`;
    cab[k] = v;
  }
  const itens: unknown[] = [];
  for (const [k, i] of f.itens.entries()) {
    const r = `Item ${i.item ?? k + 1}`;
    const [quantidade, valorUnitario, desconto] = [doCampo(i.quantidade), doCampo(i.valorUnitario), doCampo(i.desconto)];
    if (Number.isNaN(quantidade)) return `${r}: quantidade inválida.`;
    if (Number.isNaN(valorUnitario)) return `${r}: valor unitário inválido.`;
    if (Number.isNaN(desconto)) return `${r}: desconto inválido.`;
    const fases = i.fases.map((x) => ({ pavimento: x.pavimento, fase: x.fase, subfase: x.subfase, quantidade: doCampo(x.quantidade) }));
    const ruim = fases.findIndex((x) => Number.isNaN(x.quantidade));
    if (ruim >= 0) return `${r}, fase ${ruim + 1}: quantidade inválida.`;
    itens.push({ ...(i.item ? { item: i.item } : {}), produto: i.produto, quantidade, valorUnitario, desconto, dataEntrega: i.dataEntrega, observacao: i.observacao, formulacao: i.formulacao, fases });
  }
  const pagamentos: unknown[] = [];
  for (const [k, g] of f.pagamentos.entries()) {
    const v = doCampo(g.valor);
    if (Number.isNaN(v)) return `Forma de pagamento, linha ${k + 1}: valor inválido.`;
    pagamentos.push({ ...(g.linha === undefined ? {} : { linha: g.linha }), forma: g.forma, vencimento: g.vencimento, banco: g.banco, condicao: g.condicao, observacao: g.observacao, valor: v });
  }
  return { ...(codigo ? { codigo } : {}), ...cab, itens, pagamentos };
}

// ---------------- Gerar OPs

/** Quanto de cada item ainda não tem OP. A OP que atende vários itens é repartida entre eles, na ordem; a cancelada não conta. */
export function semOpPorItem(pedido: string, itens: ItemPedidoErp[], ops: Array<Pick<ProducaoErp, 'situacao' | 'quantidade' | 'pedidos'>>): Map<number, number> {
  const falta = new Map(itens.map((i) => [i.item, i.quantidade]));
  for (const o of ops) {
    if (o.situacao === 'cancelada') continue;
    let resta = o.quantidade;
    for (const { item } of o.pedidos.filter((p) => p.pedido === pedido)) {
      const usa = Math.min(resta, falta.get(item) ?? 0);
      if (usa > 0) { falta.set(item, r4(falta.get(item)! - usa)); resta = r4(resta - usa); }
    }
  }
  return falta;
}

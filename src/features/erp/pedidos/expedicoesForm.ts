import { hoje } from '../estoques/estoquesExemplo';
import { contem, r4 } from '../estoques/estoquesRegras';
import { codigoDaPessoa } from '../notas/notasRegras';
import { doNumero, nomeEm, partesDoItem, type EntradaPedido, type ExpedicaoErp, type PedidoErp } from './pedidosErp';
import { doCampo, paraCampo } from './pedidosForm';

// O formulário da expedição (Nova e Alterar; 2026-12-23) sem Firebase, para os testes (tests/erp-pedidos-real.test.ts): a carteira a carregar, o
// documento em campos e a volta para o que a Function erpExpedicaoGravar espera, que confere tudo de novo.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#gravação-da-expedição.

type Item = Record<string, string>;
export const CABECALHO_CARGA = {
  empresa: '', data: '', funcionario: '', modalidadeFrete: '', transportador: '', placa: '', ufPlaca: '', motorista: '', dataSaida: '', mensagemNota: '', observacao: '',
};
export type CabecalhoCarga = typeof CABECALHO_CARGA;
/** Uma linha da carga ou da carteira: o item do pedido, ou a fase dele. */
type Alvo = { pedido: string; item: number; pavimento: string; fase: string; subfase: string };
export type LinhaForm = Alvo & { chave: string; produto: string; quantidade: string };
export type Pendente = Alvo & { chave: string; produto: string; quantidade: number; entregue: number; emCarga: number; pendente: number };
export type FormCarga = { cab: CabecalhoCarga; itens: LinhaForm[] };

const alvo = (pedido: string, item: number, f: { pavimento?: string; fase?: string; subfase?: string } | null): Alvo & { chave: string } => {
  const [pavimento, fase, subfase] = [f?.pavimento ?? '', f?.fase ?? '', f?.subfase ?? ''];
  return { chave: [pedido, item, pavimento, fase, subfase].join('|'), pedido, item, pavimento, fase, subfase };
};

export function formDaCarga(x: ExpedicaoErp | null): FormCarga {
  if (!x) return { cab: { ...CABECALHO_CARGA, data: hoje() }, itens: [] };
  const cab = { ...CABECALHO_CARGA };
  for (const k of Object.keys(cab) as Array<keyof CabecalhoCarga>) cab[k] = x[k] ?? '';
  return { cab, itens: (x.itens ?? []).map((i) => ({ ...alvo(i.pedido, i.item, i), produto: i.produto, quantidade: paraCampo(i.quantidade) })) };
}

/** O que a Function espera, ou o que falta preencher. */
export function cargaParaGravar({ cab, itens }: FormCarga, codigo?: string): Record<string, unknown> | string {
  if (!cab.empresa) return 'Escolha a empresa.';
  if (!cab.data) return 'Informe a data.';
  const transportador = codigoDaPessoa(cab.transportador);
  if (cab.transportador.trim() && !transportador) return 'Escolha o transportador da lista ou digite o código.';
  if (!itens.length) return 'A expedição precisa de pelo menos um item.';
  const linhas = itens.map(({ pedido, item, pavimento, fase, subfase, quantidade }) => ({ pedido, item, pavimento, fase, subfase, quantidade: doCampo(quantidade) }));
  const ruim = linhas.findIndex((l) => !(l.quantidade > 0));
  if (ruim >= 0) return `Linha ${ruim + 1}: informe a quantidade.`;
  return { ...(codigo ? { codigo } : {}), ...cab, transportador, itens: linhas };
}

/** Os pedidos de venda com saldo a entregar que podem ir para uma carga, na ordem do índice (do maior código para o menor). */
export function pedidosParaCarga(pedidos: EntradaPedido[], f: { empresa: string; pedido: string; cliente: string; obra: string }, status: Item[], obras: Map<string, string>): EntradaPedido[] {
  const semExpedicao = new Set(status.filter((s) => ['1', 'true'].includes(s.naoPermiteExpedicao)).map((s) => s.codigo));
  const numero = doNumero(pedidos, f.pedido);
  return pedidos.filter((p) => p.tipo === 'V' && p.situacao === 'normal' && p.pendente > 0 && !semExpedicao.has(p.status) && numero(p) && (!f.empresa || p.empresa === f.empresa)
    && (!f.cliente.trim() || contem(p.nomeCliente, f.cliente)) && (!f.obra.trim() || contem(nomeEm(obras, p.subcentro), f.obra)));
}

/** O que falta entregar destes pedidos, por fase quando o item tem fases, já sem o que está nas outras cargas abertas (`cargas` não tem a que está na tela). */
export function carteiraDaCarga(pedidos: PedidoErp[], cargas: ExpedicaoErp[]): Pendente[] {
  return pedidos.flatMap((p) => (p.itens ?? []).flatMap((i) => {
    const partes = partesDoItem(p.codigo, i, cargas);
    const abertas = cargas.filter((c) => c.status === 'aberta').flatMap((c) => c.itens ?? []).filter((l) => l.pedido === p.codigo && l.item === i.item);
    const linhas: Pendente[] = partes.map((x) => ({
      ...alvo(p.codigo, i.item, x.fase), produto: i.produto, quantidade: x.quantidade, entregue: x.entregue, emCarga: x.emCarga, pendente: r4(Math.max(0, x.falta - x.emCarga)),
    }));
    // Quando as fases não somam o item, o resto vai sem fase.
    const soma = (campo: 'quantidade' | 'entregue' | 'emCarga') => linhas.reduce((s, l) => s + l[campo], 0);
    const quantidade = r4(i.quantidade - soma('quantidade'));
    if (i.fases?.length && quantidade > 0) {
      const entregue = r4(Math.max(0, (i.entregue ?? 0) - soma('entregue')));
      const emCarga = r4(Math.max(0, abertas.reduce((s, l) => s + l.quantidade, 0) - soma('emCarga')));
      linhas.push({ ...alvo(p.codigo, i.item, null), produto: i.produto, quantidade, entregue, emCarga, pendente: r4(Math.max(0, quantidade - entregue - emCarga)) });
    }
    return linhas.filter((l) => l.pendente > 0);
  }));
}

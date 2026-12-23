import { useEffect } from 'react';
import { documentId, where } from 'firebase/firestore';
import type { TituloErp } from '../financeiro/titulosRegras';
import { avisoCheio, buscarErp, usePesquisa } from '../leituraErp';
import { buscarNotasDosPedidos } from '../notas/notasErp';
import { carteiraDaCarga } from './expedicoesForm';
import { saldoDoItem, type ExpedicaoErp, type PedidoErp } from './pedidosErp';

// Leitura dos Pedidos e da Expedição do ERP com dados reais (2026-12-23): o que as fichas e os relatórios leem além dos índices.
// Cada documento é uma leitura. As contas ficam em pedidosErp.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

/** De 30 em 30, o máximo de valores de um `in`. */
const partes = (codigos: string[]) => { const c = [...new Set(codigos)]; return Array.from({ length: Math.ceil(c.length / 30) }, (_, k) => c.slice(k * 30, k * 30 + 30)); };
/** Os documentos com estes códigos (os que não existem ficam de fora). */
export const lerPorCodigos = async <T>(colecao: string, codigos: string[]): Promise<T[]> =>
  (await Promise.all(partes(codigos).map((p) => buscarErp<T>(colecao, [where(documentId(), 'in', p)], 30)))).flatMap((r) => r.lista);

/** Quanto falta entregar do produto nestes pedidos (os códigos separados por vírgula), que é o que eles reservam do estoque. */
export async function lerReservado({ produto, pedidos }: { produto: string; pedidos: string }) {
  const lista = await lerPorCodigos<PedidoErp>('erp-pedidos', pedidos ? pedidos.split(',') : []);
  return { produto, quantidade: lista.flatMap((p) => p.itens ?? []).filter((i) => i.produto === produto).reduce((s, i) => s + saldoDoItem(i), 0) };
}

/** Quantos pedidos uma pesquisa da carteira lê: o máximo de valores de um `array-contains-any`. */
export const PEDIDOS_POR_CARTEIRA = 30;
/** O que falta entregar destes pedidos (até 30), descontadas as outras cargas abertas; `menos` é a carga que está na tela. */
export async function lerCarteira({ pedidos, menos }: { pedidos: string[]; menos?: string }) {
  const [docs, cargas] = await Promise.all([lerPorCodigos<PedidoErp>('erp-pedidos', pedidos), buscarErp<ExpedicaoErp>('erp-expedicoes', [where('pedidos', 'array-contains-any', pedidos)])]);
  return carteiraDaCarga(docs.sort((a, b) => Number(b.codigo) - Number(a.codigo)), cargas.lista.filter((c) => c.codigo !== menos));
}

/** As cargas do pedido, as notas dos itens dele e os títulos dessas notas (o Elevor não liga nenhum título direto ao pedido). Notas e títulos, só para quem os vê. */
async function lerLigados({ codigo, veNotas, veTitulos }: { codigo: string; veNotas: boolean; veTitulos: boolean }) {
  const [cargas, notas] = await Promise.all([
    buscarErp<ExpedicaoErp>('erp-expedicoes', [where('pedidos', 'array-contains', codigo)]), veNotas ? buscarNotasDosPedidos([codigo]) : { lista: [], aviso: '' },
  ]);
  const titulos = await Promise.all(partes(veTitulos ? notas.lista.map((n) => n.codigo) : []).map((p) => buscarErp<TituloErp>('erp-titulos', [where('nota', 'in', p)])));
  return {
    cargas: cargas.lista.sort((a, b) => Number(b.codigo) - Number(a.codigo)), notas: notas.lista,
    titulos: titulos.flatMap((t) => t.lista).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.sequencia - b.sequencia),
    aviso: avisoCheio(cargas.cheio || titulos.some((t) => t.cheio)) || notas.aviso,
  };
}
/** O que está ligado ao pedido, lido ao abrir a ficha. */
export function useLigadosDoPedido(codigo: string, veNotas: boolean, veTitulos: boolean) {
  const { resultado, carregando, erro, pesquisar } = usePesquisa(lerLigados);
  useEffect(() => { pesquisar({ codigo, veNotas, veTitulos }); }, [codigo, veNotas, veTitulos, pesquisar]);
  return { ligados: resultado, carregando: carregando || (!resultado && !erro), erro };
}

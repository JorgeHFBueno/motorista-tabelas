import { where } from 'firebase/firestore';
import type { Valores } from '../estoques/relatoriosEstoque';
import { avisoCheio, buscarErp, buscarPorPeriodo, lerDocumentoErp, lerItens } from '../leituraErp';
import { buscarNotasDosPedidos, buscarNotasPorNumero } from '../notas/notasErp';
import { numeroDaNota, type NotaErp } from '../notas/notasRegras';
import { PARTES_INDICE_PESSOAS, type EntradaPessoa, type PessoaErp } from '../pessoas/pessoasRegras';
import type { EntradaProducao } from '../producao/producaoRegras';
import { PARTES_INDICE, type EntradaProduto } from '../produtos/produtosRegras';
import { nomesDoCatalogo, porPedido, statusEncerrados, type EntradaExpedicao, type EntradaPedido, type ExpedicaoErp, type PedidoErp } from './pedidosErp';
import { lerPorCodigos } from './pedidosLeitura';
import {
  avisoComissoes, linhasDaCarteira, linhasDeCanhotos, linhasDeExpedicoes, linhasDePedidos, numerosDigitados, pedidosDaCarteira, pedidosDoRelatorio, temNota,
  type CadastrosComercial,
} from './relatoriosComercialRegras';

// A leitura dos relatórios do Comercial ao Gerar (2026-12-23), sempre do servidor. Os cadastros são 12 leituras; o resto é um documento por
// pedido, carga ou nota do período. As contas ficam em relatoriosComercialRegras.ts.

type Item = Record<string, string>;
const partes = (nome: string, n: number) => Array.from({ length: n }, (_, k) => `${nome}-${k}`);
const catalogo = async (nome: string) => (await lerItens<Record<string, unknown>>('erp-catalogos', [nome]))
  .map((i): Item => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')])));
const indice = <T>(nome: string) => lerItens<T>('erp-indices', [nome]);
const juntar = (...avisos: string[]) => avisos.filter(Boolean).join(' ') || undefined;

/** Os cadastros dos relatórios: pessoas (2), produtos (4) e 6 catálogos. */
async function cadastros(): Promise<CadastrosComercial & { itensStatus: Item[] }> {
  const [pessoas, produtos, grupos, naturezas, vendedores, status, subcentros, fases] = await Promise.all([
    lerItens<EntradaPessoa>('erp-indices', partes('pessoas', PARTES_INDICE_PESSOAS)), lerItens<EntradaProduto>('erp-indices', partes('produtos', PARTES_INDICE)),
    ...['grupos-produtos', 'naturezas-operacao', 'vendedores', 'status-pedido', 'subcentros-custo', 'fases-obra'].map(catalogo),
  ] as [Promise<EntradaPessoa[]>, Promise<EntradaProduto[]>, ...Array<Promise<Item[]>>]);
  return {
    pessoas: new Map(pessoas.map((p) => [p.codigo, p])), produtos: new Map(produtos.map((p) => [p.codigo, p])), grupos, naturezas: new Map(naturezas.map((n) => [n.codigo, n])),
    vendedores: nomesDoCatalogo(vendedores), status: nomesDoCatalogo(status), subcentros: nomesDoCatalogo(subcentros), fases: nomesDoCatalogo(fases), itensStatus: status,
  };
}

/** Os pedidos do período ou, com o número, os que o têm (sem nenhum, o do código do Elevor). */
async function lerPedidos(f: Valores): Promise<{ lista: PedidoErp[]; cheio: boolean }> {
  const numero = f.numero?.trim();
  if (!numero) return buscarPorPeriodo<PedidoErp>('erp-pedidos', f.periodo === 'entrega' ? 'dataEntrega' : 'data', f.de, f.ate);
  const achados = await buscarErp<PedidoErp>('erp-pedidos', [where('numero', '==', numero)]);
  if (achados.lista.length || !/^\d+$/.test(numero)) return achados;
  const doCodigo = await lerDocumentoErp<PedidoErp>('erp-pedidos', numero);
  return { lista: doCodigo ? [doCodigo] : [], cheio: false };
}

export async function gerarPedidos(f: Valores) {
  const [c, lidos] = await Promise.all([cadastros(), lerPedidos(f)]);
  const pedidos = pedidosDoRelatorio(lidos.lista, f, c);
  const analitica = f.tipo_analise !== 'sintetica';
  const [notas, ops] = await Promise.all([
    analitica && f.mostrar_notas === 'true' ? buscarNotasDosPedidos(pedidos.filter(temNota).map((p) => p.codigo)) : null,
    analitica && f.mostrar_producao === 'true' ? indice<EntradaProducao>('producoes') : [],
  ]);
  const numeros = porPedido((notas?.lista ?? []).filter((n) => n.situacao === 'normal').map((n) => ({ pedidos: n.pedidos ?? [], numero: numeroDaNota(n) })));
  return {
    linhas: linhasDePedidos(pedidos, f, c, { notas: new Map([...numeros].map(([p, l]) => [p, l.map((n) => n.numero)])), ops: porPedido(ops) }),
    aviso: juntar(avisoCheio(lidos.cheio), notas?.aviso ?? ''),
  };
}

/** Pelo índice, só os pedidos com o que entregar são lidos, e as cargas deles: as abertas e, nos itens com fases, as finalizadas. */
export async function gerarCarteira(f: Valores) {
  const [c, pedidos, cargas] = await Promise.all([cadastros(), indice<EntradaPedido>('pedidos'), indice<EntradaExpedicao>('expedicoes')]);
  const abertos = pedidosDaCarteira(pedidos, f, statusEncerrados(c.itensStatus), c.pessoas);
  const lidos = await lerPorCodigos<PedidoErp>('erp-pedidos', abertos.map((p) => p.codigo));
  const todos = new Set(lidos.map((p) => p.codigo));
  const comFases = new Set(lidos.filter((p) => (p.itens ?? []).some((i) => i.fases?.length)).map((p) => p.codigo));
  const daCarteira = cargas.filter((x) => x.pedidos.some((p) => (x.status === 'aberta' ? todos : comFases).has(p)));
  return { linhas: linhasDaCarteira(lidos, await lerPorCodigos<ExpedicaoErp>('erp-expedicoes', daCarteira.map((x) => x.codigo)), f, c) };
}

export async function gerarExpedicoes(f: Valores) {
  const [c, pedidos, lidas] = await Promise.all([cadastros(), indice<EntradaPedido>('pedidos'), buscarPorPeriodo<ExpedicaoErp>('erp-expedicoes', 'data', f.de, f.ate)]);
  return { linhas: linhasDeExpedicoes(lidas.lista, f, c, new Map(pedidos.map((p) => [p.codigo, p]))), aviso: juntar(avisoCheio(lidas.cheio)) };
}

/** Com os números, o período não conta; as Etiquetas leem também o cadastro de cada pessoa, pelo endereço. */
export async function gerarCanhotos(f: Valores) {
  const numeros = numerosDigitados(f.numero);
  const [c, cargas, lidas] = await Promise.all([
    cadastros(), indice<EntradaExpedicao>('expedicoes'),
    numeros.length ? buscarNotasPorNumero(numeros)
      : buscarPorPeriodo<NotaErp>('erp-notas', 'emissao', f.de, f.ate).then((r) => ({ lista: r.lista, aviso: avisoCheio(r.cheio) })),
  ]);
  const cargasPorPedido = porPedido(cargas);
  let linhas = linhasDeCanhotos(lidas.lista, f, c, cargasPorPedido);
  if (f.tipo_impressao === 'etiquetas') {
    const mostradas = new Set(linhas.map((l) => l.id));
    const notas = lidas.lista.filter((n) => mostradas.has(n.codigo));
    const pessoas = await lerPorCodigos<PessoaErp>('erp-pessoas', notas.map((n) => n.pessoa ?? '').filter(Boolean));
    linhas = linhasDeCanhotos(notas, f, c, cargasPorPedido, new Map(pessoas.map((p) => [p.codigo, p])));
  }
  return { linhas, aviso: juntar(lidas.aviso) };
}

export const gerarComissoes = async () => ({ linhas: [], aviso: avisoComissoes(await catalogo('vendedores')) });

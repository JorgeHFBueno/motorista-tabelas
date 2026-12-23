import { filtroDeProdutos, contem, r2, r4 } from '../estoques/estoquesRegras';
import { codigoDaPessoa, diasEntre, type EntradaExpedicao } from '../notas/notasRegras';
import type { EntradaPessoa } from '../pessoas/pessoasRegras';
import type { EntradaProduto } from '../produtos/produtosRegras';

// Pedidos e Expedição do ERP com dados reais (2026-12-23): os tipos de erp-pedidos, erp-expedicoes e dos índices, os filtros das consultas, o
// painel e as contas das fichas. Sem Firebase, para os testes (tests/erp-pedidos-real.test.ts); as contas dos relatórios ficam em
// relatoriosComercialRegras.ts. Campo ausente no documento vale vazio, zero ou falso. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

type Item = Record<string, string>;
export type { EntradaExpedicao };
/** Um pedido em erp-indices/pedidos. */
export type EntradaPedido = {
  codigo: string; numero: string; tipo: 'V' | 'C'; empresa: string; status: string; situacao: 'normal' | 'cancelado'; data: string; dataEntrega: string;
  cliente: string; nomeCliente: string; vendedor: string; centro: string; subcentro: string; valor: number; pendente: number; produtos: string[];
};
export type FasePedidoErp = { pavimento?: string; fase?: string; subfase?: string; quantidade: number; entregue?: number };
export type ItemPedidoErp = {
  item: number; produto: string; quantidade: number; valorUnitario: number; valorTotal: number; entregue?: number; faturado?: number; desconto?: number;
  dataEntrega?: string; observacao?: string; formulacao?: string; descricaoProdutos?: string; fases?: FasePedidoErp[]; componentes?: Array<{ produto: string; quantidade: number }>;
};
export type PagamentoPedidoErp = {
  forma: string; vencimento?: string; valor: number; banco?: string; meio?: string; titulo?: string; condicao?: string; adiantamento?: string; observacao?: string;
  parcelaCartao?: number; totalParcelasCartao?: number; cheque?: { banco?: string; numero?: string; titular?: string };
};
export type PedidoErp = {
  codigo: string; numero: string; tipo: 'V' | 'C'; status: string; situacao: 'normal' | 'cancelado'; motivoCancelamento?: string; data: string; dataEntrega?: string;
  dataSaida?: string; horaSaida?: string; empresa?: string; cliente?: string; vendedor?: string; natureza?: string; condicao?: string; forma?: string; banco?: string;
  centro?: string; subcentro?: string; numeroOrigem?: string; consumidorFinal?: string; valor?: number; desconto?: number; descontoPontualidade?: number; frete?: number;
  observacoes?: string; observacoesAdicionais?: string; tipoEntrega?: string; modalidadeFrete?: string; transportador?: string; placa?: string; ufPlaca?: string;
  volumesQuantidade?: number; volumesNumeracao?: string; volumesEspecie?: string; sequenciaEntrega?: number;
  itens?: ItemPedidoErp[]; pagamentos?: PagamentoPedidoErp[]; /** O Elevor guarda o código do usuário; o ERP, o uid e o nome. */
  interacoes?: Array<{ quando: string; usuarioElevor?: string; autor?: string; nomeAutor?: string; status: string; texto: string }>;
  arquivos?: Array<{ descricao: string; nome: string }>;
  /** Só nos que vieram do Elevor. */
  importadoEm?: unknown;
};
export type ItemExpedicaoErp = {
  pedido: string; item: number; produto: string; quantidade: number; quantidadeSeparada?: number; nota?: string; pavimento?: string; fase?: string; subfase?: string;
};
export type ExpedicaoErp = {
  codigo: string; data: string; status: 'aberta' | 'finalizada'; empresa?: string; modalidadeFrete?: string; transportador?: string; placa?: string; ufPlaca?: string;
  funcionario?: string; motorista?: string; dataSaida?: string; horaSaida?: string; dataChegada?: string; horaChegada?: string; dataFechamento?: string;
  mensagemNota?: string; identificacao?: string; observacao?: string; itens?: ItemExpedicaoErp[]; pedidos?: string[];
};

export const SEM_GRAVACAO = 'A gravação deste módulo ainda não foi ligada.';
/** O tipo de entrega do Elevor, pela ordem da lista da tela dele (0 em 801 pedidos, 1 em 20). */
export const TIPOS_ENTREGA: Record<string, string> = { 0: 'Entregar', 1: 'Retirar no Estabelecimento' };
export const STATUS_EXPEDICAO: Record<ExpedicaoErp['status'], string> = { aberta: 'Aberto', finalizada: 'Finalizado' };

/** As descrições de um catálogo pelo código (no dos vendedores, o nome). */
export const nomesDoCatalogo = (itens: Item[] | undefined) =>
  new Map((itens ?? []).map((i) => [i.codigo, i.descricao || i.nome || i.codigo]));
/** O nome no catálogo; sem ele, o próprio código (nunca fica em branco o que o documento tem). */
export const nomeEm = (nomes: Map<string, string>, codigo: string | undefined) => (codigo ? nomes.get(codigo) ?? codigo : '');

// ---------------- status

/** O catálogo do Elevor não marca qual status encerra o pedido: é o "Finalizado", pelo nome. */
export const encerra = (descricao: string) => /^\W*(\d+\W*)?finaliz/i.test(descricao);
const marcado = (v: string | undefined) => v === 'true' || v === '1';
export const statusEncerrados = (status: Item[]) => new Set(status.filter((s) => encerra(s.descricao ?? '')).map((s) => s.codigo));
/** Os status pela descrição, que começa com o número do processo (01-, 02-...); os sem número depois. */
export const statusEmOrdem = (status: Item[]) => [...status].sort((a, b) => (a.descricao ?? '').localeCompare(b.descricao ?? '', 'pt-BR', { numeric: true }));

// ---------------- Consulta de Pedidos (CL_Pedidos)

export const FILTRO_PEDIDOS_ERP = {
  empresa: '', numero: '', de: '', ate: '', periodo: 'data', cliente: '', vendedor: '', transportador: '', tipo: 'V', situacao: 'normal', opcao: 'pendentes', status: '',
  expedicao: '', uf: '', cidade: '', grupo: '', produto: '', centro: '', subcentro: '',
};
export type FiltroPedidosErp = typeof FILTRO_PEDIDOS_ERP;
export type CadastrosPedidos = {
  pessoas: Map<string, EntradaPessoa>; produtos: Map<string, EntradaProduto>; grupos: Item[]; cargasPorPedido: Map<string, EntradaExpedicao[]>;
};

/** O pedido que a equipe conhece é o do número; o código do Elevor só vale quando nenhum pedido tem aquele número. */
export function doNumero(pedidos: Array<Pick<EntradaPedido, 'numero' | 'codigo'>>, texto: string) {
  const t = texto.trim();
  if (!t) return () => true;
  const campo = pedidos.some((p) => p.numero === t) ? 'numero' : 'codigo';
  return (p: Pick<EntradaPedido, 'numero' | 'codigo'>) => p[campo] === t;
}
/** A pessoa do filtro: pelo código (ou "código - nome", da lista) ou por parte do nome ou da fantasia. */
export function passaPessoa(texto: string, codigo: string | undefined, pessoa: Pick<EntradaPessoa, 'nome' | 'fantasia'> | undefined, nome = '') {
  if (!texto.trim()) return true;
  const doTexto = codigoDaPessoa(texto);
  return doTexto ? codigo === doTexto : contem(pessoa?.nome || nome, texto) || contem(pessoa?.fantasia, texto);
}
const noPeriodo = (dia: string | undefined, f: { de: string; ate: string }) => (!f.de || (!!dia && dia >= f.de)) && (!f.ate || (!!dia && dia <= f.ate));

/** As listas por pedido (as cargas ou as OPs do índice). */
export function porPedido<T extends { pedidos: string[] }>(lista: T[]): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const x of lista) for (const p of x.pedidos) { const l = mapa.get(p); if (l) l.push(x); else mapa.set(p, [x]); }
  return mapa;
}

/** A consulta sobre o índice, na ordem dele (do maior código para o menor). */
export function filtrarPedidosErp(pedidos: EntradaPedido[], f: FiltroPedidosErp, c: CadastrosPedidos): EntradaPedido[] {
  const numero = doNumero(pedidos, f.numero);
  const temFiltroProduto = Boolean(f.produto.trim() || f.grupo);
  const produto = filtroDeProdutos(c.produtos, c.grupos, { produto: f.produto, grupo: f.grupo });
  return pedidos.filter((p) => {
    const pessoa = c.pessoas.get(p.cliente);
    const cargas = c.cargasPorPedido.get(p.codigo) ?? [];
    return (!f.empresa || p.empresa === f.empresa) && numero(p) && passaPessoa(f.cliente, p.cliente, pessoa, p.nomeCliente)
      && (!f.vendedor || p.vendedor === f.vendedor) && (!f.status || p.status === f.status) && (!f.tipo || p.tipo === f.tipo) && (!f.situacao || p.situacao === f.situacao)
      && (f.opcao !== 'pendentes' || p.pendente > 0) && (f.opcao !== 'entregues' || (p.produtos.length > 0 && !(p.pendente > 0)))
      && (!f.uf || pessoa?.uf === f.uf) && (!f.cidade.trim() || contem(pessoa?.cidade, f.cidade))
      && (!temFiltroProduto || p.produtos.some(produto)) && (!f.centro || p.centro === f.centro) && (!f.subcentro || p.subcentro === f.subcentro)
      && noPeriodo(f.periodo === 'entrega' ? p.dataEntrega : p.data, f)
      && (!f.expedicao.trim() || cargas.some((x) => x.codigo === f.expedicao.trim())) && (!f.transportador || cargas.some((x) => x.transportador === f.transportador));
  });
}

// ---------------- Painel de Pedidos (CL_PedidosPainel)

/** Uma coluna por status "Mostrar Painel" que não encerra o pedido e um cartão por pedido não cancelado; `dia` é até quando os dias contam. */
export function painelPedidosErp(pedidos: EntradaPedido[], status: Item[], f: { empresa: string; vendedor: string; centro: string }, dia: string) {
  return statusEmOrdem(status.filter((s) => marcado(s.mostrarPainel) && !encerra(s.descricao ?? ''))).map((s) => ({
    codigo: s.codigo, descricao: s.descricao,
    cartoes: pedidos.filter((p) => p.situacao === 'normal' && p.status === s.codigo && (!f.empresa || p.empresa === f.empresa) && (!f.vendedor || p.vendedor === f.vendedor)
      && (!f.centro || p.centro === f.centro)).map((pedido) => ({ pedido, dias: pedido.data ? Math.max(0, diasEntre(pedido.data, dia)) : 0 })),
  }));
}

// ---------------- ficha do pedido

/** Produtos − desconto + acréscimo + frete = valor. O documento não guarda o acréscimo (zero em todos no Elevor): é o que falta para o valor. */
export function totaisDoPedido(p: Pick<PedidoErp, 'itens' | 'valor' | 'desconto' | 'frete'>) {
  const produtos = r2((p.itens ?? []).reduce((s, i) => s + (i.valorTotal ?? 0), 0));
  const [desconto, frete, total] = [p.desconto ?? 0, p.frete ?? 0, p.valor ?? 0];
  return { produtos, desconto, frete, acrescimo: r2(total - produtos + desconto - frete), total };
}
export const saldoDoItem = (i: Pick<ItemPedidoErp, 'quantidade' | 'entregue'>) => r4(Math.max(0, i.quantidade - (i.entregue ?? 0)));

const chaveFase = (x: { pavimento?: string; fase?: string; subfase?: string }) => `${x.pavimento ?? ''}|${x.fase ?? ''}|${x.subfase ?? ''}`;
/** Reparte uma quantidade entre as fases: primeiro o que as cargas dizem de cada fase; o resto, na ordem, até encher cada uma. */
function repartir(fases: Array<{ chave: string; cabe: number }>, total: number, cargas: ItemExpedicaoErp[]): number[] {
  const daFase = new Map<string, number>();
  for (const c of cargas) daFase.set(chaveFase(c), (daFase.get(chaveFase(c)) ?? 0) + c.quantidade);
  let resta = total;
  const partes = fases.map((f) => {
    const q = Math.max(0, Math.min(f.cabe, daFase.get(f.chave) ?? 0, resta));
    daFase.set(f.chave, (daFase.get(f.chave) ?? 0) - q);
    resta -= q;
    return q;
  });
  return partes.map((q, k) => { const mais = Math.max(0, Math.min(fases[k].cabe - q, resta)); resta -= mais; return r4(q + mais); });
}
export type ParteDoItem = { fase: FasePedidoErp | null; quantidade: number; entregue: number; emCarga: number; falta: number };
/**
 * O item por fase da obra (ou uma linha só, sem fases), com o entregue, o que está em carga aberta e o que falta. O Elevor deixou o entregue
 * da fase zerado em todas: ele sai das cargas finalizadas, e a soma das fases é o entregue do item.
 */
export function partesDoItem(pedido: string, i: ItemPedidoErp, cargas: ExpedicaoErp[]): ParteDoItem[] {
  const linhas = (status: ExpedicaoErp['status']) => cargas.filter((c) => c.status === status).flatMap((c) => c.itens ?? []).filter((l) => l.pedido === pedido && l.item === i.item);
  const abertas = linhas('aberta');
  const emCarga = r4(abertas.reduce((s, l) => s + l.quantidade, 0));
  if (!i.fases?.length) return [{ fase: null, quantidade: i.quantidade, entregue: i.entregue ?? 0, emCarga, falta: saldoDoItem(i) }];
  const entregue = repartir(i.fases.map((f) => ({ chave: chaveFase(f), cabe: f.quantidade })), i.entregue ?? 0, linhas('finalizada'));
  const carga = repartir(i.fases.map((f, k) => ({ chave: chaveFase(f), cabe: r4(f.quantidade - entregue[k]) })), emCarga, abertas);
  return i.fases.map((fase, k) => ({ fase, quantidade: fase.quantidade, entregue: entregue[k], emCarga: carga[k], falta: r4(Math.max(0, fase.quantidade - entregue[k])) }));
}
/** "TÉRREO / ESTRUTURA": o pavimento, a fase e a subfase que houver. */
export const nomeDaFase = (x: { pavimento?: string; fase?: string; subfase?: string } | null, fases: Map<string, string>) =>
  [x?.pavimento, x?.fase, x?.subfase].filter(Boolean).map((c) => nomeEm(fases, c)).join(' / ');
/** Quanto a carga leva do pedido. */
export function levaDoPedido(x: Pick<ExpedicaoErp, 'itens'>, pedido: string) {
  const itens = (x.itens ?? []).filter((i) => i.pedido === pedido);
  return { itens: itens.length, quantidade: r4(itens.reduce((s, i) => s + i.quantidade, 0)) };
}

// ---------------- Consulta de Expedições (CL_Expedicao)

export const FILTRO_EXPEDICOES_ERP = { empresa: '', numero: '', de: '', ate: '', status: 'aberta', statusPedido: '', transportador: '', identificacao: '' };
export type FiltroExpedicoesErp = typeof FILTRO_EXPEDICOES_ERP;
const placa = (t: string) => t.replace(/[\s-]/g, '');

/** A consulta sobre o índice, na ordem dele (da maior carga para a menor). */
export function filtrarExpedicoesErp(cargas: EntradaExpedicao[], f: FiltroExpedicoesErp, pedidos: Map<string, EntradaPedido>): EntradaExpedicao[] {
  return cargas.filter((x) => (!f.empresa || x.empresa === f.empresa) && (!f.numero.trim() || x.codigo === f.numero.trim()) && (!f.status || x.status === f.status)
    && (!f.transportador || x.transportador === f.transportador) && noPeriodo(x.data, f) && (!f.identificacao.trim() || contem(placa(x.placa), placa(f.identificacao)))
    && (!f.statusPedido || x.pedidos.some((p) => pedidos.get(p)?.status === f.statusPedido)));
}
export const totalDaCarga = (x: Pick<ExpedicaoErp, 'itens'>) => r4((x.itens ?? []).reduce((s, i) => s + i.quantidade, 0));

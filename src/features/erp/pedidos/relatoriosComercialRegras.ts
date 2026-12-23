import { data } from '../estoques/estoquesExemplo';
import { contem, filtroDeProdutos, r2, r4 } from '../estoques/estoquesRegras';
import type { LinhaRel, Valores } from '../estoques/relatoriosEstoque';
import {
  cargasDaNota, codigoDaPessoa, naturezaDeCompra, naturezaDeVenda, transportadoresDaNota, type EntradaExpedicao, type NotaErp,
} from '../notas/notasRegras';
import type { EntradaPessoa, PessoaErp } from '../pessoas/pessoasRegras';
import type { EntradaProducao } from '../producao/producaoRegras';
import type { EntradaProduto } from '../produtos/produtosRegras';
import {
  nomeDaFase, nomeEm, partesDoItem, passaPessoa, saldoDoItem, STATUS_EXPEDICAO, totalDaCarga, type EntradaPedido, type ExpedicaoErp, type ItemPedidoErp, type PedidoErp,
} from './pedidosErp';

// As contas dos relatórios do Comercial com dados reais (2026-12-23), sem Firebase, para os testes (tests/erp-pedidos-real.test.ts): os filtros
// e as linhas do Relatório de Pedidos, da Carteira a Entregar, do Relatório de Expedições, da Relação de Canhotos e o aviso das Comissões. As
// definições ficam em relatoriosComercial.ts e a leitura em relatoriosComercialLeitura.ts.

type Item = Record<string, string>;
/** Os cadastros que os relatórios usam para trocar os códigos pelos nomes e filtrar. */
export type CadastrosComercial = {
  pessoas: Map<string, EntradaPessoa>; produtos: Map<string, EntradaProduto>; grupos: Item[]; naturezas: Map<string, Item>;
  vendedores: Map<string, string>; status: Map<string, string>; subcentros: Map<string, string>; fases: Map<string, string>;
};
const marcada = (v: string | undefined) => v === 'true';
const nomeProduto = (c: CadastrosComercial, codigo: string) => `${codigo} - ${c.produtos.get(codigo)?.descricao ?? ''}`;
const nomePessoa = (c: CadastrosComercial, codigo: string | undefined) => (codigo ? c.pessoas.get(codigo)?.nome ?? codigo : '');
const entregaDo = (p: PedidoErp, i: ItemPedidoErp) => i.dataEntrega || p.dataEntrega || '';
/** Compras e Vendas restringem pela natureza (sem natureza, pelo tipo); as duas ou nenhuma = todas. */
const passaCompraVenda = (f: Valores, compra: boolean, venda: boolean) =>
  (!(marcada(f.compras) && !marcada(f.vendas)) || compra) && (!(marcada(f.vendas) && !marcada(f.compras)) || venda);
const comparar = (a: unknown, b: unknown) => String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', { numeric: true });

// ---------------- Relatório de Pedidos (RL_Pedidos)

/** Faturado: algum item tem quantidade em nota não cancelada (o `faturado` do item já é essa soma). */
export const temNota = (p: Pick<PedidoErp, 'itens'>) => (p.itens ?? []).some((i) => (i.faturado ?? 0) > 0);

/** Os filtros do pedido (os do item ficam em linhasDePedidos). */
export function pedidosDoRelatorio(pedidos: PedidoErp[], f: Valores, c: CadastrosComercial): PedidoErp[] {
  return pedidos.filter((p) => {
    const pessoa = c.pessoas.get(p.cliente ?? '');
    const n = c.naturezas.get(p.natureza ?? '');
    return (!f.empresa || p.empresa === f.empresa) && (f.tipo === 'T' || !f.tipo || p.tipo === f.tipo) && passaPessoa(f.cliente ?? '', p.cliente, pessoa)
      && (!f.subcentro || p.subcentro === f.subcentro) && (!f.situacao || p.situacao === f.situacao) && (!f.vendedor || p.vendedor === f.vendedor)
      && (!f.status || p.status === f.status) && (!f.frete_conta || p.modalidadeFrete === f.frete_conta)
      && (f.faturamento !== 'faturados' || temNota(p)) && (f.faturamento !== 'pendentes' || !temNota(p))
      && (!f.banco || p.banco === f.banco || (p.pagamentos ?? []).some((g) => g.banco === f.banco)) && (!f.centro || p.centro === f.centro)
      && (!f.uf || pessoa?.uf === f.uf) && (!f.natureza || p.natureza === f.natureza)
      && passaCompraVenda(f, n ? naturezaDeCompra(n) : p.tipo === 'C', n ? naturezaDeVenda(n) : p.tipo === 'V');
  });
}

const SOMADAS = ['quantidade', 'entregue', 'saldo', 'valor_total', 'valor_saldo'];
/** Uma linha por item, com o grupo da Análise; na Sintética, uma por grupo. `notas` e `ops` só vêm quando as colunas delas foram pedidas. */
export function linhasDePedidos(pedidos: PedidoErp[], f: Valores, c: CadastrosComercial, ligados: { notas?: Map<string, string[]>; ops?: Map<string, EntradaProducao[]> } = {}): LinhaRel[] {
  const doFiltro = filtroDeProdutos(c.produtos, c.grupos, { produto: f.produto, grupo: f.grupo });
  const passaProduto = (codigo: string) => doFiltro(codigo) && (!f.marca?.trim() || contem(c.produtos.get(codigo)?.marca, f.marca));
  const linhas: LinhaRel[] = [];
  for (const p of pedidos) {
    const cliente = nomePessoa(c, p.cliente);
    for (const i of p.itens ?? []) {
      const saldo = saldoDoItem(i);
      if (!passaProduto(i.produto) || (f.opcao === 'pendentes' && !(saldo > 0)) || (f.opcao === 'entregues' && saldo > 0)) continue;
      const entrega = entregaDo(p, i);
      let grupo = f.quebra === 'produto' ? nomeProduto(c, i.produto) : f.quebra === 'pedido' ? `Pedido ${p.numero}` : f.quebra === 'obra' ? nomeEm(c.subcentros, p.subcentro) || '(sem obra)'
        : f.quebra === 'entrega' ? data(entrega) || '(sem data)' : cliente || '(sem cliente)';
      if (marcada(f.agrupar_vendedor)) grupo = `${nomeEm(c.vendedores, p.vendedor) || '(sem vendedor)'} / ${grupo}`;
      linhas.push({
        grupo, pedido_id: p.codigo, numero: p.numero, data: p.data, entrega, cliente, status: nomeEm(c.status, p.status), produto: nomeProduto(c, i.produto),
        quantidade: i.quantidade, entregue: i.entregue ?? 0, saldo, valor_unitario: i.valorUnitario, valor_total: i.valorTotal,
        valor_saldo: r2(i.quantidade ? (saldo * i.valorTotal) / i.quantidade : 0), item: i.item,
        total_pedido: r2((p.valor ?? 0) - (marcada(f.sem_frete) ? p.frete ?? 0 : 0)), obs: p.observacoes ?? '',
        vencimentos: [...new Set((p.pagamentos ?? []).map((g) => g.vencimento ?? '').filter(Boolean))].sort().map((d) => data(d)).join(', '),
        notas: (ligados.notas?.get(p.codigo) ?? []).join(', '),
        producao: (ligados.ops?.get(p.codigo) ?? []).filter((o) => o.produto === i.produto && o.situacao === 'normal').map((o) => o.codigo).join(', '),
      });
    }
  }
  if (f.tipo_analise === 'sintetica') {
    const grupos = new Map<string, LinhaRel>();
    for (const l of linhas) {
      const g = grupos.get(String(l.grupo)) ?? { item_grupo: l.grupo, ...Object.fromEntries(SOMADAS.map((k) => [k, 0])) };
      for (const k of SOMADAS) g[k] = r4(Number(g[k]) + Number(l[k] ?? 0));
      grupos.set(String(l.grupo), g);
    }
    return [...grupos.values()].sort((a, b) => comparar(a.item_grupo, b.item_grupo));
  }
  // Pela data de entrega, na ordem do calendário (o grupo é dd/mm/aaaa).
  const ordem = (l: LinhaRel) => (f.quebra === 'entrega' && !marcada(f.agrupar_vendedor) ? l.entrega : l.grupo);
  return linhas.sort((a, b) => comparar(ordem(a), ordem(b)) || comparar(a.numero, b.numero) || Number(a.item) - Number(b.item));
}

// ---------------- Carteira a Entregar

/** Os pedidos da carteira, pelo índice: venda, normal, com o que entregar e num status que não encerra o pedido. */
export const pedidosDaCarteira = (pedidos: EntradaPedido[], f: Valores, encerrados: Set<string>, pessoas: Map<string, EntradaPessoa>) =>
  pedidos.filter((p) => p.tipo === 'V' && p.situacao === 'normal' && p.pendente > 0 && !encerrados.has(p.status) && (!f.empresa || p.empresa === f.empresa)
    && (!f.subcentro || p.subcentro === f.subcentro) && (!f.status || p.status === f.status) && passaPessoa(f.cliente ?? '', p.cliente, pessoas.get(p.cliente), p.nomeCliente));

/** O que falta entregar, por obra e fase (o item sem fases é uma linha só), com o que já está nas cargas abertas. */
export function linhasDaCarteira(pedidos: PedidoErp[], cargas: ExpedicaoErp[], f: Valores, c: CadastrosComercial): LinhaRel[] {
  return pedidos.flatMap((p) => {
    const obra = nomeEm(c.subcentros, p.subcentro) || `(sem obra) ${nomePessoa(c, p.cliente)}`;
    return (p.itens ?? []).flatMap((i) => {
      const entrega = entregaDo(p, i);
      if (f.ate && (!entrega || entrega > f.ate)) return [];
      return partesDoItem(p.codigo, i, cargas).filter((x) => x.falta > 0).map((x): LinhaRel => ({
        obra, fase: nomeDaFase(x.fase, c.fases) || '—', pedido_id: p.codigo, numero: p.numero, status: nomeEm(c.status, p.status), entrega, produto: nomeProduto(c, i.produto),
        quantidade: x.quantidade, entregue: x.entregue, em_carga: x.emCarga, falta: x.falta, item: i.item,
      }));
    });
  }).sort((a, b) => comparar(a.obra, b.obra) || comparar(a.fase, b.fase) || comparar(a.numero, b.numero) || Number(a.item) - Number(b.item));
}

// ---------------- Relatório de Expedições

export function linhasDeExpedicoes(cargas: ExpedicaoErp[], f: Valores, c: CadastrosComercial, pedidos: Map<string, EntradaPedido>): LinhaRel[] {
  return cargas.filter((x) => (!f.empresa || x.empresa === f.empresa) && (!f.status || x.status === f.status)
    && passaPessoa(f.transportador ?? '', x.transportador, c.pessoas.get(x.transportador ?? '')))
    .sort((a, b) => a.data.localeCompare(b.data) || Number(a.codigo) - Number(b.codigo))
    .map((x) => {
      const doIndice = (x.pedidos ?? []).map((p) => pedidos.get(p));
      return {
        id: x.codigo, numero: x.codigo, data: x.data, saida: x.dataSaida ?? '', status: STATUS_EXPEDICAO[x.status], transportador: nomePessoa(c, x.transportador), placa: x.placa ?? '',
        pedidos: (x.pedidos ?? []).map((p, k) => doIndice[k]?.numero || p).join(', '),
        clientes: [...new Set(doIndice.map((p) => p?.nomeCliente ?? '').filter(Boolean))].join(', '),
        obras: [...new Set(doIndice.map((p) => nomeEm(c.subcentros, p?.subcentro)).filter(Boolean))].join(', '), quantidade: totalDaCarga(x), observacao: x.observacao ?? '',
      };
    });
}

// ---------------- Relação de Canhotos

export const numerosDigitados = (texto: string | undefined) => (texto ?? '').split(/[\s,;]+/).filter((x) => /^\d{1,15}$/.test(x));

/** As notas não canceladas. O transportador é o da nota; sem ele, o das cargas dos pedidos dela. `enderecos` só vem nas Etiquetas. */
export function linhasDeCanhotos(
  notas: NotaErp[], f: Valores, c: CadastrosComercial, cargasPorPedido: Map<string, EntradaExpedicao[]>, enderecos: Map<string, PessoaErp> = new Map(),
): LinhaRel[] {
  const agrupar = marcada(f.agrupar);
  const codigoTransportador = codigoDaPessoa(f.transportador ?? '');
  return notas.flatMap((n): LinhaRel[] => {
    const nat = c.naturezas.get(n.natureza ?? '');
    const pessoa = c.pessoas.get(n.pessoa ?? '');
    const codigos = transportadoresDaNota(n, cargasDaNota(n, cargasPorPedido));
    const transportador = codigos.map((t) => nomePessoa(c, t)).join(', ') || n.transporte?.nome || '';
    if (n.situacao !== 'normal' || (f.empresa && n.empresa !== f.empresa) || !passaPessoa(f.cliente ?? '', n.pessoa, pessoa) || (f.vendedor && n.vendedor !== f.vendedor)
      || (f.natureza && n.natureza !== f.natureza) || !passaCompraVenda(f, nat ? naturezaDeCompra(nat) : n.tipo === 'E', nat ? naturezaDeVenda(nat) : n.tipo === 'S')
      || (f.transportador?.trim() && !(codigoTransportador ? codigos.includes(codigoTransportador) : contem(transportador, f.transportador)))) return [];
    const e = enderecos.get(n.pessoa ?? '');
    return [{
      grupo_transportador: agrupar ? transportador || '(sem transportador)' : null, id: n.codigo, numero: n.numero, serie: n.serie ?? '', emissao: n.emissao,
      pessoa: n.pessoa ? `${nomePessoa(c, n.pessoa)} (${n.pessoa})` : '', endereco: [e?.endereco, e?.numero, e?.complemento].filter(Boolean).join(', '), bairro: e?.bairro ?? '',
      cidade: pessoa?.cidade ? `${pessoa.cidade} / ${pessoa.uf}` : '', cep: e?.cep ?? '', transportador, valor: n.valorTotal ?? 0, recebimento: '', assinatura: '',
    }];
  }).sort((a, b) => comparar(a.grupo_transportador, b.grupo_transportador) || String(a.emissao).localeCompare(String(b.emissao)) || comparar(a.numero, b.numero));
}

// ---------------- Relatório de Comissões

/** Por que o relatório sai vazio: o Elevor não guardou comissão nos pedidos, e o cadastro de vendedores está sem percentual. */
export function avisoComissoes(vendedores: Item[]): string {
  const com = vendedores.filter((v) => Number(String(v.comissao ?? '').replace(',', '.')) > 0).length;
  return com ? `${com} vendedor(es) têm percentual no cadastro, mas o cálculo das comissões ainda não foi ligado aos títulos reais: nenhum valor é mostrado.`
    : 'Não há comissão a calcular: nenhum dos vendedores tem percentual no cadastro, e o Elevor não guardou comissão nos pedidos.';
}

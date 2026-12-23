/* Limpeza da Produção (2026-12-23; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Projeto do banco da Produção" e "Fichas de
 * limpeza da Produção"): as 360-producoes* → erp-producoes (a OP com os componentes realizados e os pedidos atendidos dentro), o índice
 * erp-indices/producoes e o catálogo erp-catalogos/status-producao. Funções puras: o limpar.ts lê, chama e grava.
 *
 * - O status Aberto do Elevor tem o código 0: aqui ele é "0", e não vazio.
 * - A Sequencia dos status está vazia no Elevor: a ordem sai do número no nome (100, 101...), com o Aberto antes, os sem número depois e
 *   o que finaliza por último.
 * - A OP cancelada depois de mexer no estoque foi estornada no Kardex (conferido aqui): `estoqueAtualizado` dela é falso.
 * - A ligação com o pedido vem pelo código do item e vira pedido + sequência, como na nota e na expedição.
 * - O custo médio de cada componente fica como o Elevor gravou na OP, sem recálculo.
 * Campo ausente vale vazio, como no Comercial. */
import type { Linha } from './bruto360';
import { agrupar, codigo, dia, numero, texto, verdade } from './limpezaFinanceiro';

type Doc = Record<string, unknown>;
type Avisar = (a: string) => void;
type Componente = { produto: string; quantidade: number; custoMedio: number };
export type FontesProducao = Record<'producoes' | 'componentes' | 'ligacoes' | 'status' | 'pedidosItens' | 'kardex', Linha[]>;

const r4 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 10000) / 10000;
/** Meia unidade da segunda casa: o Kardex guarda a quantidade com menos casas que o componente da OP. */
const PERTO = 0.0051;

/** Só os campos com valor. */
const semVazios = (doc: Doc): Doc => Object.fromEntries(Object.entries(doc).filter(([, v]) => v !== '' && v !== undefined));

/** Os status de produção, já na ordem do painel. */
export function statusProducaoDoElevor(linhas: Linha[]) {
  const peso = (l: Linha) => {
    if (verdade(l.Finalizado)) return 1e6;
    if (String(l.Cod) === '0') return -1;
    const n = /^\s*(\d+)/.exec(String(l.Descricao ?? ''));
    return n ? Number(n[1]) : 1e5;
  };
  return [...linhas].sort((a, b) => peso(a) - peso(b) || numero(a.Cod) - numero(b.Cod)).map((l, i) => ({
    codigo: String(l.Cod), descricao: texto(l.Descricao), sequencia: i + 1, atualizaEstoque: verdade(l.AtualizaEstoque), finalizado: verdade(l.Finalizado),
    painel: verdade(l.ListarPainelProducoes), reservaComponentes: verdade(l.AtualizarEstoqueDisponivelComponentes),
    reservaProduto: verdade(l.AtualizarEstoqueDisponivelProdutoASerProduzido),
  }));
}

/** As OPs, o índice da consulta e o catálogo de status. */
export function producaoDoElevor(f: FontesProducao, nomes: Map<string, string>, avisar: Avisar): Record<string, Doc> {
  const docs: Record<string, Doc> = {};
  const status = statusProducaoDoElevor(f.status);
  const codigosStatus = new Set(status.map((s) => s.codigo));
  const itemPedido = new Map(f.pedidosItens.map((i) => [codigo(i.Cod), { pedido: codigo(i.CodPedidos), item: numero(i.Item) }]));
  const compPorOp = agrupar(f.componentes, (l) => codigo(l.CodProducoes));
  const ligPorOp = agrupar(f.ligacoes, (l) => codigo(l.CodProducoes));
  const indice: Doc[] = [];
  for (const l of f.producoes) {
    const cod = codigo(l.Cod);
    const st = String(l.CodProducoesStatus ?? '');
    if (!codigosStatus.has(st)) throw new Error(`Produção ${cod}: status ${st || '(vazio)'} fora do catálogo.`);
    const cancelada = String(l.Situacao).toUpperCase() === 'C';
    const pedidos = (ligPorOp.get(cod) ?? []).map((x) => {
      const p = itemPedido.get(codigo(x.CodPedidosItens));
      if (!p?.pedido || !p.item) throw new Error(`Produção ${cod}: item de pedido ${codigo(x.CodPedidosItens)} não encontrado.`);
      return p;
    });
    const op = semVazios({
      codigo: cod, empresa: codigo(l.CodEmpresas), cliente: codigo(l.CodClientes), produto: codigo(l.CodProdutos), formulacao: codigo(l.CodProdutosFormulacoes),
      quantidade: numero(l.Quantidade), quantidadeUnidades: numero(l.QuantidadeUnidades) || undefined, status: st, situacao: cancelada ? 'cancelada' : 'normal',
      motivoCancelamento: texto(l.MotivoCancelamento, 500), abertura: dia(l.DataAbertura), previsao: dia(l.DataPrevisao), fechamento: dia(l.DataFechamento),
      estoqueAtualizado: verdade(l.EstoqueAtualizado) && !cancelada, estoqueAtualizadoEm: cancelada ? '' : dia(l.DataAtualizacaoEstoque),
      tipoEstoqueProduto: String(l.TipoEstoqueProdutoFinal ?? 1), tipoEstoqueComponentes: String(l.TipoEstoqueBaixaComponentes ?? 1),
      funcionario: codigo(l.CodFuncionarios), observacao: texto(l.Observacao, 4000), usuarioElevor: codigo(l.CodUsuariosCriacao),
      componentes: (compPorOp.get(cod) ?? []).sort((a, b) => numero(a.Cod) - numero(b.Cod))
        .map((c): Componente => ({ produto: codigo(c.CodProdutos), quantidade: numero(c.Quantidade), custoMedio: numero(c.CustoMedio) })),
      pedidos,
    });
    docs[`erp-producoes/${cod}`] = op;
    indice.push({
      codigo: cod, empresa: op.empresa ?? '', produto: op.produto ?? '', quantidade: op.quantidade, status: st, situacao: op.situacao, abertura: op.abertura ?? '',
      previsao: op.previsao ?? '', fechamento: op.fechamento ?? '', cliente: op.cliente ?? '', nomeCliente: nomes.get(String(op.cliente ?? '')) ?? '',
      pedidos: [...new Set(pedidos.map((p) => p.pedido))],
    });
  }
  docs['erp-indices/producoes'] = { itens: indice.sort((a, b) => numero(b.codigo) - numero(a.codigo)) };
  docs['erp-catalogos/status-producao'] = { itens: status };

  const existe = new Set(f.producoes.map((l) => codigo(l.Cod)));
  const orfaos = f.componentes.filter((c) => !existe.has(codigo(c.CodProducoes))).length;
  const semComponente = f.producoes.filter((l) => !compPorOp.has(codigo(l.Cod))).length;
  const apagadas = new Set(f.kardex.map((k) => codigo(k.CodProducoes)).filter((c) => c && !existe.has(c)));
  if (orfaos) avisar(`${orfaos} componente(s) sem OP no Elevor: ficaram fora.`);
  if (semComponente) avisar(`${semComponente} OP(s) sem componentes.`);
  if (apagadas.size) avisar(`${apagadas.size} OP(s) apagada(s) no Elevor ainda aparecem no Kardex: ${[...apagadas].join(', ')}.`);
  return docs;
}

/** Confere com o Elevor: as contagens e, no Kardex, o que cada OP tirou e deu entrada no estoque. */
export function conferirProducao(f: FontesProducao, docs: Record<string, Doc>): string[] {
  const linhas: string[] = [];
  const bate = (nome: string, a: number, b: number) => linhas.push(`${Math.abs(a - b) < 0.0001 ? 'ok' : 'DIFERENÇA'} ${nome}: ${a} × ${b}`);
  const ops = Object.entries(docs).filter(([k]) => k.startsWith('erp-producoes/')).map(([, v]) => v);
  const existe = new Set(f.producoes.map((l) => codigo(l.Cod)));
  bate('ordens de produção', ops.length, f.producoes.length);
  bate('quantidade produzida', r4(ops.reduce((s, o) => s + numero(o.quantidade), 0)), r4(f.producoes.reduce((s, l) => s + numero(l.Quantidade), 0)));
  bate('componentes', ops.reduce((s, o) => s + (o.componentes as Componente[]).length, 0), f.componentes.filter((c) => existe.has(codigo(c.CodProducoes))).length);
  bate('itens de pedido', ops.reduce((s, o) => s + (o.pedidos as Doc[]).length, 0), f.ligacoes.filter((x) => existe.has(codigo(x.CodProducoes))).length);
  // O líquido de cada produto no Kardex da OP: entrada positiva, saída negativa.
  const liquido = new Map<string, Map<string, number>>();
  for (const k of f.kardex) {
    const cod = codigo(k.CodProducoes);
    if (!cod) continue;
    const m = liquido.get(cod) ?? liquido.set(cod, new Map()).get(cod)!;
    const p = codigo(k.CodProdutos);
    m.set(p, (m.get(p) ?? 0) + (String(k.Situacao).toUpperCase() === 'E' ? 1 : -1) * numero(k.QuantidadeNota));
  }
  let conferidas = 0;
  const diferentes: string[] = [];
  for (const o of ops) {
    const esperado = new Map<string, number>();
    if (o.estoqueAtualizado) {
      for (const c of o.componentes as Componente[]) esperado.set(c.produto, (esperado.get(c.produto) ?? 0) - c.quantidade);
      esperado.set(String(o.produto), (esperado.get(String(o.produto)) ?? 0) + numero(o.quantidade));
    }
    const kardex = liquido.get(String(o.codigo)) ?? new Map<string, number>();
    const iguais = [...new Set([...esperado.keys(), ...kardex.keys()])].every((p) => Math.abs((esperado.get(p) ?? 0) - (kardex.get(p) ?? 0)) <= PERTO);
    if (iguais) conferidas += 1; else diferentes.push(String(o.codigo));
  }
  linhas.push(`${diferentes.length ? 'DIFERENÇA' : 'ok'} OPs com o estoque igual ao do Kardex: ${conferidas} de ${ops.length}${diferentes.length ? ` (${diferentes.slice(0, 10).join(', ')})` : ''}`);
  const indice = Buffer.byteLength(JSON.stringify(docs['erp-indices/producoes']));
  linhas.push(`${indice < 900_000 ? 'ok' : 'DIFERENÇA'} índice das produções: ${indice} bytes`);
  return linhas;
}

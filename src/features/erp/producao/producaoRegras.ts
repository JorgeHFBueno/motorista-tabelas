import { lerNumero } from '../estoques/estoquesExemplo';
import type { LinhaRel, Valores } from '../estoques/relatoriosEstoque';
import type { FormulacaoProduto } from '../produtos/produtosRegras';

// Produção do ERP com dados reais (2026-12-23): os tipos de erp-producoes e do índice, os filtros da consulta, o painel e as contas dos
// relatórios. Sem Firebase: a leitura fica nas telas e em relatoriosProducao.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md.

export type StatusProducaoErp = { codigo: string; descricao: string; sequencia: number; atualizaEstoque: boolean; finalizado: boolean; painel: boolean };
export type ComponenteErp = { produto: string; quantidade: number; custoMedio: number };
export type ProducaoErp = {
  codigo: string; empresa?: string; cliente?: string; produto?: string; formulacao?: string; quantidade: number; quantidadeUnidades?: number; status: string;
  situacao: 'normal' | 'cancelada'; motivoCancelamento?: string; abertura?: string; previsao?: string; fechamento?: string; estoqueAtualizado: boolean;
  estoqueAtualizadoEm?: string; tipoEstoqueProduto: string; tipoEstoqueComponentes: string; funcionario?: string; observacao?: string;
  componentes: ComponenteErp[]; pedidos: Array<{ pedido: string; item: number }>;
  /** Só nas que vieram do Elevor. */
  importadoEm?: unknown;
};
/** Uma OP em erp-indices/producoes. */
export type EntradaProducao = {
  codigo: string; empresa: string; produto: string; quantidade: number; status: string; situacao: 'normal' | 'cancelada'; abertura: string; previsao: string;
  fechamento: string; cliente: string; nomeCliente: string; pedidos: string[];
};
/** O que as contas precisam saber de um produto (do índice dos produtos). */
export type ProdutoBasico = { codigo: string; descricao: string; unidade: string; grupo: string; referencia?: string; custo?: number };

const r2 = (v: number) => Math.round((v + Number.EPSILON * Math.sign(v)) * 100) / 100;
const r4 = (v: number) => Math.round((v + Number.EPSILON * Math.sign(v)) * 10000) / 10000;
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const contem = (texto: string, parte: string) => semAcento(texto).includes(semAcento(parte.trim()));
/** O código exato ou um pedaço da descrição. */
const ehProduto = (p: ProdutoBasico | undefined, codigo: string, busca: string) => codigo === busca.trim() || contem(p?.descricao ?? '', busca);

/** Os itens do catálogo (texto) como status, na ordem do painel. */
export const statusDoCatalogo = (itens: Array<Record<string, string>>): StatusProducaoErp[] => itens.map((i) => ({
  codigo: i.codigo, descricao: i.descricao, sequencia: Number(i.sequencia), atualizaEstoque: i.atualizaEstoque === 'true', finalizado: i.finalizado === 'true', painel: i.painel === 'true',
})).sort((a, b) => a.sequencia - b.sequencia);

export const FILTRO_PRODUCAO = { empresa: '', numero: '', pedido: '', cliente: '', produto: '', status: '', de: '', ate: '', periodo: 'abertura', situacao: 'normal' };
export type FiltroProducao = typeof FILTRO_PRODUCAO;

/** A consulta sobre o índice, da maior OP para a menor (a ordem dele). */
export function filtrarOps(ops: EntradaProducao[], produtos: Map<string, ProdutoBasico>, f: FiltroProducao): EntradaProducao[] {
  return ops.filter((o) => {
    const dia = f.periodo === 'fechamento' ? o.fechamento : f.periodo === 'previsao' ? o.previsao : o.abertura;
    return (!f.empresa || o.empresa === f.empresa) && (!f.numero.trim() || o.codigo === f.numero.trim()) && (!f.pedido.trim() || o.pedidos.includes(f.pedido.trim()))
      && (!f.cliente.trim() || o.cliente === f.cliente.trim() || contem(o.nomeCliente, f.cliente)) && (!f.produto.trim() || ehProduto(produtos.get(o.produto), o.produto, f.produto))
      && (!f.status || o.status === f.status) && (f.situacao === 'ambas' || o.situacao === f.situacao) && (!f.de || (!!dia && dia >= f.de)) && (!f.ate || (!!dia && dia <= f.ate));
  });
}

/** Uma coluna por status do painel, um cartão por OP em aberto (nem cancelada nem finalizada), da mais antiga para a mais nova. */
export function painelOps(ops: EntradaProducao[], status: StatusProducaoErp[], empresa: string, hoje: string) {
  const finalizados = new Set(status.filter((s) => s.finalizado).map((s) => s.codigo));
  const dias = (de: string) => (de ? Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000) : 0);
  const abertas = ops.filter((o) => o.situacao === 'normal' && !finalizados.has(o.status) && (!empresa || o.empresa === empresa))
    .sort((a, b) => Number(a.codigo) - Number(b.codigo)).map((op) => ({ op, dias: dias(op.abertura) }));
  const colunas = status.filter((s) => s.painel || abertas.some((c) => c.op.status === s.codigo)).map((s) => {
    const cartoes = abertas.filter((c) => c.op.status === s.codigo);
    return { status: s, cartoes, quantidade: r4(cartoes.reduce((t, c) => t + c.op.quantidade, 0)) };
  });
  return { colunas, total: abertas.length };
}

export const custoDaOp = (o: Pick<ProducaoErp, 'componentes'>) => r2(o.componentes.reduce((s, c) => s + c.quantidade * c.custoMedio, 0));

/** O previsto de cada componente pela fórmula da OP (ou a padrão do produto): quantidade por unidade × quantidade da OP, com a perda. */
export function previstoDaOp(o: Pick<ProducaoErp, 'formulacao' | 'quantidade'>, formulacoes: FormulacaoProduto[] | undefined): Map<string, number> {
  const formula = formulacoes?.find((f) => f.codigo === o.formulacao) ?? (o.formulacao ? undefined : formulacoes?.find((f) => f.padrao));
  const previsto = new Map<string, number>();
  for (const i of formula?.itens ?? []) previsto.set(i.componente, r4((previsto.get(i.componente) ?? 0) + i.quantidade * o.quantidade * (1 + (i.perda || 0) / 100)));
  return previsto;
}

// ---------------- Lançamento de Produção

export type LinhaComponente = { chave: string; produto: string; quantidade: string; previsto: number | null };
/** O que falta no formulário antes de mandar para a Function (que confere tudo de novo). */
export function conferirForm(f: { empresa: string; produto: string; quantidade: string; componentes: LinhaComponente[]; gradeVelha: boolean }): string {
  if (!f.empresa) return 'Escolha a empresa.';
  if (!f.produto) return 'Escolha o produto a produzir.';
  if (!((lerNumero(f.quantidade) ?? 0) > 0)) return 'Informe a quantidade a produzir.';
  if (f.gradeVelha) return 'O produto, a formulação ou a quantidade mudou depois de carregar: clique em Carregar Componentes de novo.';
  const k = f.componentes.findIndex((c) => !((lerNumero(c.quantidade) ?? -1) >= 0));
  return k >= 0 ? `Componente ${k + 1}: informe a quantidade (0 se não usou).` : '';
}
/** O custo dos componentes pelo custo médio de hoje na empresa. */
export const custoDoForm = (componentes: LinhaComponente[], saldos: Map<string, { custoMedio: number }>) =>
  r4(componentes.reduce((s, c) => s + (lerNumero(c.quantidade) ?? 0) * (saldos.get(c.produto)?.custoMedio ?? 0), 0));

// ---------------- Contas dos relatórios

const nome = (produtos: Map<string, ProdutoBasico>, codigo: string) => [codigo, produtos.get(codigo)?.descricao].filter(Boolean).join(' - ');
const porProduto = (a: LinhaRel, b: LinhaRel) => String(a.produto).localeCompare(String(b.produto), 'pt-BR');

/** Relatório de Produções: por OP, por produto (Sintética) ou o consumo somado dos componentes. */
export function linhasDeProducoes(ops: ProducaoErp[], produtos: Map<string, ProdutoBasico>, status: StatusProducaoErp[], f: Valores): LinhaRel[] {
  const lista = ops.filter((o) => {
    const p = produtos.get(o.produto ?? '');
    return (!f.empresa || o.empresa === f.empresa) && (!f.status || o.status === f.status) && (!f.situacao || o.situacao === f.situacao)
      && (!f.cliente?.trim() || o.cliente === f.cliente.trim()) && (!f.pedido?.trim() || o.pedidos.some((x) => x.pedido === f.pedido.trim()))
      && (!f.grupo || p?.grupo === f.grupo) && (!f.produto?.trim() || ehProduto(p, o.produto ?? '', f.produto)) && (!f.referencia?.trim() || contem(p?.referencia ?? '', f.referencia));
  }).sort((a, b) => Number(a.codigo) - Number(b.codigo));
  if (f.resumo_componentes === 'true') {
    const soma = new Map<string, { quantidade: number; custo: number }>();
    for (const c of lista.flatMap((o) => o.componentes)) {
      const s = soma.get(c.produto) ?? { quantidade: 0, custo: 0 };
      soma.set(c.produto, { quantidade: s.quantidade + c.quantidade, custo: s.custo + c.quantidade * c.custoMedio });
    }
    return [...soma].map(([p, s]) => ({ produto: nome(produtos, p), unidade: produtos.get(p)?.unidade ?? '', quantidade: r4(s.quantidade), custo: r2(s.custo) })).sort(porProduto);
  }
  if (f.analise === 'sintetica') {
    const soma = new Map<string, { ops: number; quantidade: number; custo: number }>();
    for (const o of lista) {
      const s = soma.get(o.produto ?? '') ?? { ops: 0, quantidade: 0, custo: 0 };
      soma.set(o.produto ?? '', { ops: s.ops + 1, quantidade: r4(s.quantidade + o.quantidade), custo: r2(s.custo + custoDaOp(o)) });
    }
    return [...soma].map(([p, s]) => ({ produto: nome(produtos, p), ...s })).sort(porProduto);
  }
  const descricao = new Map(status.map((s) => [s.codigo, s.descricao]));
  return lista.map((o) => ({
    id: o.codigo, numero: Number(o.codigo), data_abertura: o.abertura ?? '', data_previsao: o.previsao ?? '', data_fechamento: o.fechamento ?? '', produto: nome(produtos, o.produto ?? ''),
    quantidade: o.quantidade, status: o.situacao === 'cancelada' ? 'Cancelada' : descricao.get(o.status) ?? o.status, pedidos: [...new Set(o.pedidos.map((x) => x.pedido))].join(', '), custo: custoDaOp(o),
  }));
}

export type ProdutoComFormula = { codigo: string; formulacoes?: FormulacaoProduto[] };
/** Produtos/Componentes: a fórmula padrão de cada produto, com o custo médio (da empresa) ou o do cadastro de cada componente. */
export function linhasDeComponentes(lidos: ProdutoComFormula[], produtos: Map<string, ProdutoBasico>, custoMedio: Map<string, number>, f: Valores): LinhaRel[] {
  return lidos.flatMap((p) => (p.formulacoes?.find((x) => x.padrao)?.itens ?? []).filter((i) => !f.componente?.trim() || ehProduto(produtos.get(i.componente), i.componente, f.componente)).map((i) => {
    const comp = produtos.get(i.componente);
    const unit = f.tipo_custo === 'medio' ? custoMedio.get(i.componente) ?? null : comp?.custo ?? null;
    return {
      produto: nome(produtos, p.codigo), componente: nome(produtos, i.componente), unidade: comp?.unidade ?? '', quantidade: i.quantidade, perda: i.perda || 0, custo_unit: unit,
      custo: r4(i.quantidade * (1 + (i.perda || 0) / 100) * (unit ?? 0)),
    };
  })).sort(porProduto);
}

/** Consumo Previsto × Real: as OPs com o estoque atualizado; o previsto da fórmula contra o que saiu, por componente. */
export function linhasDeConsumo(ops: ProducaoErp[], formulas: Map<string, FormulacaoProduto[]>, produtos: Map<string, ProdutoBasico>): LinhaRel[] {
  const soma = new Map<string, { previsto: number; real: number; valor: number }>();
  for (const o of ops.filter((x) => x.estoqueAtualizado && x.situacao === 'normal')) {
    const previsto = previstoDaOp(o, formulas.get(o.produto ?? ''));
    const real = new Map<string, number>();
    const custo = new Map<string, number>();
    for (const c of o.componentes) { real.set(c.produto, (real.get(c.produto) ?? 0) + c.quantidade); custo.set(c.produto, c.custoMedio); }
    for (const p of new Set([...previsto.keys(), ...real.keys()])) {
      const s = soma.get(p) ?? { previsto: 0, real: 0, valor: 0 };
      const [a, b] = [previsto.get(p) ?? 0, real.get(p) ?? 0];
      soma.set(p, { previsto: s.previsto + a, real: s.real + b, valor: s.valor + (b - a) * (custo.get(p) ?? 0) });
    }
  }
  return [...soma].map(([p, s]) => {
    const diferenca = r4(s.real - s.previsto);
    return {
      componente: nome(produtos, p), unidade: produtos.get(p)?.unidade ?? '', previsto: r4(s.previsto), real: r4(s.real), diferenca,
      percentual: s.previsto ? r2((100 * diferenca) / s.previsto) : null, valor_diferenca: r2(s.valor),
    };
  }).sort((a, b) => Math.abs(b.valor_diferenca) - Math.abs(a.valor_diferenca));
}

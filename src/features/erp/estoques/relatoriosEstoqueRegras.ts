import type { EntradaEstoque } from '../leituraErp';
import { data } from './estoquesExemplo';
import {
  blocosDoKardex, contem, delta, filtroDeProdutos, movimentoDe, nomeTerceiro, origemDoMovimento, r2, r4, rotuloDaChave, type MovimentoKardex, type NomesEstoque,
} from './estoquesRegras';
import type { LinhaRel, Valores } from './relatoriosEstoque';

// As contas dos relatórios de Estoques com dados reais (2026-12-23), sem Firebase, para os testes (tests/erp-estoques-real.test.ts): recebem
// os documentos já lidos (relatoriosEstoqueErp.ts) e os filtros. As definições (filtros e colunas) ficam em relatoriosEstoque.ts.

type Item = Record<string, string>;
export type ContextoEstoque = NomesEstoque & { grupos: Item[]; caminhos: Map<string, string> };
/** Os campos de erp-notas que os relatórios usam. */
export type NotaRel = {
  codigo: string; numero?: string; serie?: string; tipo: 'E' | 'S'; situacao?: string; emissao?: string; empresa?: string; pessoa?: string; nomePessoa?: string;
  natureza?: string; plano?: string; vendedor?: string; mensagem?: string; valorTotal?: number; valorProdutos?: number; valorIpi?: number; valorIcms?: number; valorFrete?: number;
  transporte?: { nome?: string; placa?: string; transportador?: string };
  itens?: Array<{ produto?: string; descricao?: string; quantidade?: number; valorUnitario?: number; valorTotal?: number; valorIpi?: number; valorIcms?: number }>;
};

const passaProduto = (ctx: ContextoEstoque, f: Valores) => filtroDeProdutos(ctx.produtos, ctx.grupos, f);
const tipoEstoque = (f: Valores) => f.tipoEstoque || '1';
const base = (codigo: string, ctx: ContextoEstoque): LinhaRel => ({
  produto_id: codigo, codigo, produto: ctx.produtos.get(codigo)?.descricao ?? '(fora do cadastro)', unidade: ctx.produtos.get(codigo)?.unidade ?? '',
});
const porProduto = (a: LinhaRel, b: LinhaRel) => String(a.produto).localeCompare(String(b.produto), 'pt-BR') || Number(a.codigo) - Number(b.codigo);
const nomeEmpresa = (codigo: string | undefined, ctx: ContextoEstoque) => ctx.empresas.get(codigo ?? '') ?? codigo ?? '';
const nomePessoa = (codigo: string | undefined, ctx: ContextoEstoque) => nomeTerceiro(codigo, ctx.pessoas);

type Resumo = { produto: string; saldo: number; medio: number | null; ultimaEntrada: string; ultimaSaida: string };
/** A posição por produto, somando as empresas (e os clientes, nos tipos 2 e 3) do filtro; o custo médio é ponderado pelos saldos positivos. */
export function posicaoPorProduto(posicao: EntradaEstoque[], f: Valores): Map<string, Resumo> {
  const mapa = new Map<string, Resumo & { quantidade: number; valor: number }>();
  for (const e of posicao) {
    if (e.tipo !== tipoEstoque(f) || (f.empresa && e.empresa !== f.empresa)) continue;
    const r = mapa.get(e.produto) ?? { produto: e.produto, saldo: 0, medio: null, ultimaEntrada: '', ultimaSaida: '', quantidade: 0, valor: 0 };
    r.saldo = r4(r.saldo + e.saldo);
    if (e.saldo > 0) { r.quantidade += e.saldo; r.valor += e.saldo * e.custoMedio; }
    r.medio = r.quantidade ? r.valor / r.quantidade : e.custoMedio;
    if (e.ultimaEntrada > r.ultimaEntrada) r.ultimaEntrada = e.ultimaEntrada;
    if (e.ultimaSaida > r.ultimaSaida) r.ultimaSaida = e.ultimaSaida;
    mapa.set(e.produto, r);
  }
  return mapa;
}

/** Posição de Estoque (valor): o saldo atual × custo médio, por grupo. Zerado traz também os produtos sem linha na posição (menos os serviços). */
export function relPosicao(posicao: EntradaEstoque[], ctx: ContextoEstoque, f: Valores): LinhaRel[] {
  const passa = passaProduto(ctx, f);
  const resumo = posicaoPorProduto(posicao, f);
  if (f.saldo === 'zero') {
    for (const p of ctx.produtos.values()) if (!resumo.has(p.codigo) && p.tipo !== 'servico') resumo.set(p.codigo, { produto: p.codigo, saldo: 0, medio: null, ultimaEntrada: '', ultimaSaida: '' });
  }
  return [...resumo.values()].filter((r) => passa(r.produto)
    && (f.saldo === 'positivo' ? r.saldo > 0 : f.saldo === 'negativo' ? r.saldo < 0 : f.saldo === 'zero' ? r.saldo === 0 : true))
    .map((r): LinhaRel => {
      const grupo = ctx.produtos.get(r.produto)?.grupo ?? '';
      return {
        ...base(r.produto, ctx), grupo: ctx.caminhos.get(grupo) ?? grupo, saldo: r.saldo, custo_medio: r.medio, valor: r2(Math.max(r.saldo, 0) * (r.medio ?? 0)),
        ultima_entrada: r.ultimaEntrada || null, ultima_saida: r.ultimaSaida || null,
      };
    }).sort((a, b) => String(a.grupo).localeCompare(String(b.grupo), 'pt-BR') || porProduto(a, b));
}

/** Relação de Acertos: os do período; ou os saldos sem acerto no período, com a data do último. `acertos` são todos os do Kardex. */
export function relAcertos(acertos: MovimentoKardex[], posicao: EntradaEstoque[], ctx: ContextoEstoque, f: Valores): LinhaRel[] {
  const passa = passaProduto(ctx, f);
  const doFiltro = acertos.filter((m) => m.tipoEstoque === tipoEstoque(f) && (!f.empresa || m.empresa === f.empresa) && passa(m.produto));
  const noPeriodo = (d: string) => (!f.de || d >= f.de) && (!f.ate || d <= f.ate);
  if (f.tipo === 'sem_acerto') {
    const chave = (x: { empresa: string; produto: string }) => `${x.empresa}|${x.produto}`;
    const comAcerto = new Set<string>();
    const ultimo = new Map<string, string>();
    for (const m of doFiltro) {
      if (noPeriodo(m.data)) comAcerto.add(chave(m));
      if (m.data > (ultimo.get(chave(m)) ?? '')) ultimo.set(chave(m), m.data);
    }
    return posicao.filter((e) => e.tipo === tipoEstoque(f) && (!f.empresa || e.empresa === f.empresa) && e.saldo !== 0 && passa(e.produto) && !comAcerto.has(chave(e)))
      .map((e): LinhaRel => ({
        ...base(e.produto, ctx), empresa: nomeEmpresa(e.empresa, ctx), saldo: e.saldo, custo: e.custoMedio, valor: r2(e.saldo * e.custoMedio), ultimo_acerto: ultimo.get(chave(e)) ?? null,
      })).sort(porProduto);
  }
  return doFiltro.filter((m) => noPeriodo(m.data)).sort((a, b) => a.data.localeCompare(b.data) || a.seq - b.seq).map((m) => ({
    ...base(m.produto, ctx), empresa: nomeEmpresa(m.empresa, ctx), data: m.data, quantidade: delta(m), saldo: m.saldoApos ?? 0, custo: m.custoMedioApos ?? 0,
    valor: r2(delta(m) * (m.custoMedioApos ?? 0)), origem: origemDoMovimento(m), motivo: m.observacao ?? null, usuario: m.usuarioElevor ?? null,
  }));
}

/** Relatório de Kardex: um grupo por chave de saldo (produto, empresa, tipo de estoque e terceiro), para o saldo nunca misturar duas. */
export function relKardex(movimentos: MovimentoKardex[], ctx: ContextoEstoque, f: Valores): LinhaRel[] {
  const tipo = f.tipo === 'todas' ? '' : f.tipo;
  return blocosDoKardex(movimentos, { empresa: f.empresa, tipoEstoque: tipoEstoque(f), tipo }, passaProduto(ctx, f), (p) => ctx.produtos.get(p)?.descricao ?? '')
    .flatMap((b) => {
      const produto = rotuloDaChave(b, ctx);
      return b.movimentos.map((m): LinhaRel => ({
        produto, data: m.data, origem: origemDoMovimento(m), origem_tipo: m.origem?.tipo ?? null, origem_codigo: m.origem?.codigo ?? null,
        entrada: m.tipo === 'E' ? m.quantidade ?? 0 : null, saida: m.tipo === 'S' ? m.quantidade ?? 0 : null, saldo_apos: m.saldoApos ?? 0, custo_medio: m.custoMedioApos ?? 0,
        pessoa: nomePessoa(m.pessoa, ctx) || null, motivo: m.observacao ?? null,
      }));
    });
}

/** Giro: as saídas do período ÷ o saldo atual, sem os acertos; em Compras/Vendas, só os movimentos de nota. */
export function relGiro(movimentos: MovimentoKardex[], posicao: EntradaEstoque[], ctx: ContextoEstoque, f: Valores): LinhaRel[] {
  const passa = passaProduto(ctx, f);
  const saldos = posicaoPorProduto(posicao, f);
  const somas = new Map<string, { entradas: number; saidas: number }>();
  for (const m of movimentos) {
    if (m.tipoEstoque !== tipoEstoque(f) || (f.empresa && m.empresa !== f.empresa) || movimentoDe(m) === 'acerto' || !passa(m.produto)) continue;
    if (f.analise === 'compras_vendas' && m.origem?.tipo !== 'nota') continue;
    const s = somas.get(m.produto) ?? { entradas: 0, saidas: 0 };
    if (m.tipo === 'E') s.entradas += m.quantidade ?? 0; else s.saidas += m.quantidade ?? 0;
    somas.set(m.produto, s);
  }
  return [...somas].map(([produto, s]): LinhaRel => {
    const saldo = saldos.get(produto)?.saldo ?? 0;
    return { ...base(produto, ctx), entradas: r4(s.entradas), saidas: r4(s.saidas), saldo, giro: saldo > 0 ? r2(s.saidas / saldo) : null };
  }).sort((a, b) => (f.ordem === 'giro' ? Number(b.giro ?? -1) - Number(a.giro ?? -1) : Number(b.saidas) - Number(a.saidas)) || porProduto(a, b));
}

/** Produtos sem Giro: pela data da última saída da posição (sem ler movimentos), da data inicial até o dia do backup. */
export function relSemGiro(posicao: EntradaEstoque[], ctx: ContextoEstoque, f: Valores): LinhaRel[] {
  const passa = passaProduto(ctx, f);
  return [...posicaoPorProduto(posicao, f).values()].filter((r) => {
    const comGiro = Boolean(r.ultimaSaida) && r.ultimaSaida >= (f.de || '');
    return passa(r.produto) && (f.tipo === 'sem' ? !comGiro : f.tipo === 'com' ? comGiro : true) && (f.estoque !== 'positivo' || r.saldo > 0);
  }).map((r): LinhaRel => ({
    ...base(r.produto, ctx), saldo: r.saldo, custo_medio: r.medio, valor: r2(r.saldo * (r.medio ?? 0)), ultima_saida: r.ultimaSaida || null,
  })).sort(porProduto);
}

// ---------------- Notas (Curva ABC e Relação de Notas)

const marcada = (n: Item | undefined, campos: string[]) => campos.some((c) => n?.[c] === '1' || n?.[c] === 'true');
/** A natureza de venda (mercadoria, entrega futura ou serviço) e a de compra, pelas marcas do Tipo da Operação no cadastro. */
export const ehVenda = (n: Item | undefined) => marcada(n, ['vendaMercadorias', 'vendaEntregaFutura', 'prestacaoServicos']);
export const ehCompra = (n: Item | undefined) => marcada(n, ['compraMercadorias', 'compraEntregaFutura', 'compraImobilizado', 'aquisicaoServicos']);

const pessoaDaNota = (n: NotaRel, ctx: ContextoEstoque) => n.nomePessoa || nomePessoa(n.pessoa, ctx);
/** Cliente ou fornecedor pelo código ou por parte do nome (o do cadastro ou o que saiu na nota). */
const passaPessoa = (n: NotaRel, texto: string | undefined, ctx: ContextoEstoque) => {
  const t = texto?.trim();
  return !t || n.pessoa === t || contem(n.nomePessoa, t) || contem(ctx.pessoas.get(n.pessoa ?? '')?.nome, t);
};
const normal = (n: NotaRel) => (n.situacao ?? 'normal') === 'normal';

/** Curva ABC pelos itens das notas do período: A soma 80% do valor, B os 15% seguintes, C o resto. */
export function relCurvaAbc(notas: NotaRel[], naturezas: Map<string, Item>, ctx: ContextoEstoque, f: Valores): LinhaRel[] {
  const compras = f.dados === 'compras';
  const passa = passaProduto(ctx, f);
  const grupos = new Map<string, { quantidade: number; valor: number }>();
  for (const n of notas) {
    const nat = naturezas.get(n.natureza ?? '');
    if (!normal(n) || n.tipo !== (compras ? 'E' : 'S') || !(compras ? ehCompra(nat) : ehVenda(nat)) || (f.empresa && n.empresa !== f.empresa)
      || (f.vendedor && n.vendedor !== f.vendedor) || !passaPessoa(n, f.pessoa, ctx)) continue;
    if (['F', 'J'].includes(f.tipoPessoa) && ctx.pessoas.get(n.pessoa ?? '')?.tipo !== f.tipoPessoa) continue;
    for (const i of n.itens ?? []) {
      const codigo = i.produto ?? '';
      if (!passa(codigo)) continue;
      const p = ctx.produtos.get(codigo);
      const nome = f.analise === 'cliente' ? pessoaDaNota(n, ctx) || '(sem cliente)' : f.analise === 'grupo' ? ctx.caminhos.get(p?.grupo ?? '') || '(sem grupo)'
        : `${codigo} - ${p?.descricao ?? i.descricao ?? ''}`;
      const g = grupos.get(nome) ?? { quantidade: 0, valor: 0 };
      grupos.set(nome, { quantidade: g.quantidade + (i.quantidade ?? 0), valor: g.valor + (i.valorTotal ?? 0) });
    }
  }
  const total = [...grupos.values()].reduce((t, g) => t + g.valor, 0);
  let acumulado = 0;
  const linhas = [...grupos].sort((a, b) => b[1].valor - a[1].valor || a[0].localeCompare(b[0], 'pt-BR')).map(([nome, g]): LinhaRel => {
    const antes = acumulado;
    const percentual = total ? (g.valor / total) * 100 : 0;
    acumulado += percentual;
    return { classe: antes < 80 ? 'A' : antes < 95 ? 'B' : 'C', nome, quantidade: r4(g.quantidade), valor: r2(g.valor), percentual: r2(percentual), acumulado: r2(acumulado) };
  });
  const limite = Number(f.resultados);
  return limite > 0 ? linhas.slice(0, limite) : linhas;
}

/** Relação de Notas: uma linha por nota; na Detalhada, uma por item, agrupadas pela nota. */
export function relNotas(notas: NotaRel[], naturezas: Map<string, Item>, planos: Map<string, Item>, ctx: ContextoEstoque, f: Valores): LinhaRel[] {
  const lista = notas.filter((n) => {
    const nat = naturezas.get(n.natureza ?? '');
    return (!f.empresa || n.empresa === f.empresa) && (!f.tipo || f.tipo === 'T' || n.tipo === f.tipo) && (!f.situacao || (n.situacao ?? 'normal') === f.situacao)
      && passaPessoa(n, f.cliente, ctx) && (!f.numero?.trim() || n.numero === f.numero.trim()) && (!f.serie?.trim() || n.serie === f.serie.trim())
      && (!f.natureza || n.natureza === f.natureza) && (!f.vendedor || n.vendedor === f.vendedor)
      && (!f.transportador?.trim() || contem(n.transporte?.nome, f.transportador) || contem(ctx.pessoas.get(n.transporte?.transportador ?? '')?.nome, f.transportador))
      && (!f.placa?.trim() || contem(n.transporte?.placa, f.placa)) && (f.compras === 'true' || !ehCompra(nat)) && (f.vendas === 'true' || !ehVenda(nat));
  }).sort((a, b) => (a.emissao ?? '').localeCompare(b.emissao ?? '') || Number(a.numero) - Number(b.numero) || Number(a.codigo) - Number(b.codigo));
  if (f.analise === 'detalhada') {
    return lista.flatMap((n) => (n.itens ?? []).map((i): LinhaRel => ({
      nota: `${n.numero ?? n.codigo}${n.serie ? `/${n.serie}` : ''} - ${pessoaDaNota(n, ctx)} (${data(n.emissao)})`,
      produto: `${i.produto ?? ''} - ${i.descricao || ctx.produtos.get(i.produto ?? '')?.descricao || ''}`, quantidade: i.quantidade ?? 0, unitario: i.valorUnitario ?? 0,
      produtos: i.valorTotal ?? 0, ipi: i.valorIpi ?? 0, icms: i.valorIcms ?? 0, total: r2((i.valorTotal ?? 0) + (i.valorIpi ?? 0)),
    })));
  }
  return lista.map((n) => {
    const plano = planos.get(n.plano ?? '');
    return {
      codigo: n.codigo, emissao: n.emissao ?? null, numero: n.numero || n.codigo, serie: n.serie ?? null, tipo: n.tipo === 'E' ? 'Entrada' : 'Saída', pessoa: pessoaDaNota(n, ctx),
      natureza: naturezas.get(n.natureza ?? '')?.descricao ?? n.natureza ?? null, plano: plano ? `${plano.conta} - ${plano.descricao}` : n.plano ?? null,
      transportador: n.transporte?.nome || nomePessoa(n.transporte?.transportador, ctx) || null, placa: n.transporte?.placa ?? null,
      produtos: n.valorProdutos ?? 0, ipi: n.valorIpi ?? 0, icms: n.valorIcms ?? 0, frete: n.valorFrete ?? 0, total: n.valorTotal ?? 0, mensagem: n.mensagem ?? null,
    };
  });
}

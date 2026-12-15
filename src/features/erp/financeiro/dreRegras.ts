// DRE e Análise de Despesas e Receitas com dados reais (2026-12-15): as contas puras, sem Firebase, para os testes. A leitura fica em
// relatoriosFinanceiroErp.ts. A DRE segue a estrutura do Elevor (erp-catalogos/dre-financeiro, e a da DRE Contábil em dre-contabil):
// cada item soma contas do plano (com as analíticas abaixo) ou outros itens, com + ou −. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.
import type { LinhaRel, Valores } from '../estoques/relatoriosEstoque';

type Item = Record<string, string>;
export type LinhaDre = { operador: '+' | '-'; tipo: 'conta' | 'item'; codigo: string };
export type ItemDre = { codigo: string; sequencia: number; descricao: string; custo?: true; linhas: LinhaDre[] };
/** O valor de cada conta do plano (pelo código) em cada mês (AAAA-MM), com sinal: o que entrou soma, o que saiu tira. */
export type ValoresConta = Map<string, Map<string, number>>;

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const porClassificacao = (a: Item, b: Item) => a.conta.localeCompare(b.conta, 'pt-BR', { numeric: true });
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const mesDe = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
const mesTexto = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;

/** Item "(-)": mostra o que saiu como valor positivo, e o item que o usa tira (Receita Líquida = Receita Bruta − Deduções). */
export const itemDeSaida = (i: Pick<ItemDre, 'descricao'>) => i.descricao.trimStart().startsWith('(-)');

/** A conta e as que estão abaixo dela no plano (pela classificação). */
export function contasAbaixo(codigo: string, planos: Item[]): Item[] {
  const base = planos.find((p) => p.codigo === codigo);
  if (!base) return [];
  return planos.filter((p) => p.conta === base.conta || p.conta.startsWith(`${base.conta}.`));
}

/** Os valores por conta e mês a partir do realizado somado no Orçamento (erp-indices/realizado-{ano}: "MM|empresa|plano|centro"). */
export function valoresDoRealizado(porAno: Record<number, Record<string, number>>, empresa: string, centro: string): ValoresConta {
  const r: ValoresConta = new Map();
  for (const [ano, valores] of Object.entries(porAno)) {
    for (const [chave, v] of Object.entries(valores)) {
      const [mes, emp, plano, cc] = chave.split('|');
      if ((empresa && emp !== empresa) || (centro && cc !== centro)) continue;
      const m = r.get(plano) ?? new Map<string, number>();
      m.set(`${ano}-${mes}`, r2((m.get(`${ano}-${mes}`) ?? 0) + v));
      r.set(plano, m);
    }
  }
  return r;
}

/** As colunas da DRE: o nome e os meses (AAAA-MM) que cada uma soma. */
export type ColunaDre = { nome: string; meses: (mes: string) => boolean; /** O mês ou o ano depois do fim do período: fica vazio. */ fora?: true };

/** As colunas pelo período e o agrupamento: os meses (até 12), os anos (até 5), o mesmo período do ano anterior e o total. */
export function colunasDre(f: Valores): ColunaDre[] {
  const de = f.de || '2026-01-01', ate = f.ate || de;
  const inicio = mesDe(de), fim = mesDe(ate);
  const dentro = (m: string) => mesDe(`${m}-01`) >= inicio && mesDe(`${m}-01`) <= fim;
  const cols: ColunaDre[] = [];
  for (let i = 0; i < 12; i++) cols.push({ nome: `m${i + 1}`, meses: (m) => m === mesTexto(inicio + i), ...(inicio + i > fim ? { fora: true as const } : {}) });
  for (let i = 0; i < 5; i++) {
    const ano = Math.floor(inicio / 12) + i;
    cols.push({ nome: `a${i + 1}`, meses: (m) => dentro(m) && Number(m.slice(0, 4)) === ano, ...(ano > Math.floor(fim / 12) ? { fora: true as const } : {}) });
  }
  cols.push({ nome: 'anterior', meses: (m) => mesDe(`${m}-01`) >= inicio - 12 && mesDe(`${m}-01`) <= fim - 12 });
  cols.push({ nome: 'total', meses: dentro });
  return cols;
}

/** Os anos que a DRE precisa ler: os do período e, no comparativo, os do ano anterior. */
export function anosDaDre(f: Valores): number[] {
  const de = Number((f.de || '2026').slice(0, 4)), ate = Number((f.ate || f.de || '2026').slice(0, 4));
  const anos: number[] = [];
  for (let a = f.agrupamento === 'comparativo' ? de - 1 : de; a <= ate; a++) anos.push(a);
  return anos;
}

/** Os nomes das colunas de mês e de ano a partir da data inicial (Jan/26, Fev/26...; 2026, 2027...). */
export function rotulosDaDre(f: Valores): Record<string, string> {
  const r: Record<string, string> = {};
  const base = mesDe(f.de || '2026-01-01');
  for (let i = 0; i < 12; i++) { const m = base + i; r[`m${i + 1}`] = `${MESES[m % 12]}/${String(Math.floor(m / 12)).slice(2)}`; }
  for (let i = 0; i < 5; i++) r[`a${i + 1}`] = String(Math.floor(base / 12) + i);
  if (f.agrupamento === 'comparativo') r.total = 'Período';
  return r;
}

/**
 * A DRE pela estrutura: uma linha por item (em destaque), com as contas analíticas que ele soma logo abaixo (as que têm valor, ou todas
 * com "Mostrar Contas sem Lançamento"). O item "(-)" mostra o que saiu como positivo; o item de custo (CMV - Composição) fica zero, porque o
 * custo das vendas ainda não existe no ERP. Referência em ciclo conta zero.
 */
export function calcularDre(estrutura: ItemDre[], planos: Item[], valores: ValoresConta, colunas: ColunaDre[], semLancamento: boolean): LinhaRel[] {
  const porCodigo = new Map(estrutura.map((i) => [i.codigo, i]));
  const soma = (conta: string, c: ColunaDre) => {
    let s = 0;
    for (const [mes, v] of valores.get(conta) ?? []) if (c.meses(mes)) s += v;
    return s;
  };
  const memo = new Map<string, number>();
  const valorItem = (codigo: string, c: ColunaDre, pilha: Set<string>): number => {
    const chave = `${codigo}|${c.nome}`;
    if (memo.has(chave)) return memo.get(chave)!;
    const item = porCodigo.get(codigo);
    if (!item || pilha.has(codigo)) return 0;
    const dentro = new Set(pilha).add(codigo);
    const sentido = itemDeSaida(item) ? -1 : 1;
    let v = 0;
    for (const l of item.linhas) {
      const op = l.operador === '-' ? -1 : 1;
      v += op * (l.tipo === 'item' ? valorItem(l.codigo, c, dentro) : sentido * contasAbaixo(l.codigo, planos).reduce((s, p) => s + soma(p.codigo, c), 0));
    }
    memo.set(chave, r2(v));
    return r2(v);
  };
  const linhas: LinhaRel[] = [];
  const variacao = (l: LinhaRel) => {
    const a = Number(l.anterior ?? 0), t = Number(l.total ?? 0);
    l.variacao = a ? Math.round((1000 * (t - a)) / Math.abs(a)) / 10 : null;
  };
  for (const item of estrutura) {
    const linha: LinhaRel = { linha: item.descricao, _destaque: 1 };
    for (const c of colunas) linha[c.nome] = c.fora ? null : valorItem(item.codigo, c, new Set());
    variacao(linha);
    linhas.push(linha);
    const sentido = itemDeSaida(item) ? -1 : 1;
    const contas = new Map<string, { conta: Item; op: number }>();
    for (const l of item.linhas.filter((x) => x.tipo === 'conta')) {
      for (const p of contasAbaixo(l.codigo, planos)) if (p.analitica === '1' && !contas.has(p.codigo)) contas.set(p.codigo, { conta: p, op: l.operador === '-' ? -1 : 1 });
    }
    for (const { conta, op } of [...contas.values()].sort((a, b) => porClassificacao(a.conta, b.conta))) {
      const l: LinhaRel = { linha: `${conta.conta} - ${conta.descricao}`, _nivel: 1 };
      let algum = false;
      for (const c of colunas) {
        if (c.fora) { l[c.nome] = null; continue; }
        const v = r2(op * sentido * soma(conta.codigo, c));
        l[c.nome] = v;
        if (v) algum = true;
      }
      if (!algum && !semLancamento) continue;
      variacao(l);
      linhas.push(l);
    }
  }
  return linhas;
}

// ---------------- Análise de Despesas e Receitas ----------------

/** Um valor da análise: a conta do plano, o centro e o subcentro, a pessoa e o valor com sinal (receita +, despesa −). */
export type LancamentoAnalise = { plano: string; centro: string; subcentro: string; pessoa: string; valor: number };

/** O rateio de um valor pelas linhas (a última fica com a diferença dos centavos). */
export function ratear(valor: number, linhas: Array<{ plano: string; centro: string; subcentro?: string; valor: number }>) {
  const total = linhas.reduce((s, l) => s + l.valor, 0);
  if (!total) return [];
  let resto = r2(valor);
  return linhas.map((l, k) => {
    const v = k === linhas.length - 1 ? resto : r2((valor * l.valor) / total);
    resto = r2(resto - v);
    return { plano: l.plano, centro: l.centro, subcentro: l.subcentro ?? '', valor: v };
  });
}

/**
 * Receitas, despesas, resultado e % das despesas por conta (Analítica), pela conta sintética do 3º grau (Sintética), por centro, por
 * subcentro ou por cliente/fornecedor, das despesas maiores para as menores. Ficam fora as contas marcadas "Não Listar no Relatório
 * Analise Despesas/Receitas". O plano filtra a conta e as que estão abaixo dela.
 */
export function analiseDespesasReceitas(f: Valores, lancamentos: LancamentoAnalise[], planos: Item[], centros: Map<string, Item>, subcentros: Map<string, Item>): LinhaRel[] {
  const porCodigo = new Map(planos.map((p) => [p.codigo, p]));
  const doPlano = f.plano ? new Set(contasAbaixo(f.plano, planos).map((p) => p.codigo)) : null;
  const sintetica = (p: Item) => {
    const partes = p.conta.split('.');
    const alvo = partes.slice(0, Math.min(3, partes.length)).join('.');
    return planos.find((x) => x.conta === alvo) ?? p;
  };
  const nome = (i: Item | undefined, c: string, vazio: string) => (c ? (i ? `${i.codigo} - ${i.descricao}` : c) : vazio);
  const grupos = new Map<string, { receitas: number; despesas: number }>();
  for (const l of lancamentos) {
    const p = porCodigo.get(l.plano);
    if (!p || p.foraAnaliseDespesas === '1' || (doPlano && !doPlano.has(l.plano)) || (f.centro && l.centro !== f.centro)) continue;
    if ((f.tipo_conta === 'despesas' && l.valor > 0) || (f.tipo_conta === 'receitas' && l.valor < 0)) continue;
    const item = f.agrupar_subcentros === 'true' ? nome(subcentros.get(l.subcentro), l.subcentro, '(sem subcentro)')
      : f.por === 'centro' ? nome(centros.get(l.centro), l.centro, '(sem centro)')
        : f.por === 'pessoa' ? l.pessoa || '(lançamento direto)'
          : f.tipo_analise === 'sintetica' ? `${sintetica(p).conta} - ${sintetica(p).descricao}` : `${p.conta} - ${p.descricao}`;
    const g = grupos.get(item) ?? { receitas: 0, despesas: 0 };
    if (l.valor > 0) g.receitas = r2(g.receitas + l.valor); else g.despesas = r2(g.despesas - l.valor);
    grupos.set(item, g);
  }
  const totalDespesas = [...grupos.values()].reduce((s, g) => s + g.despesas, 0);
  return [...grupos.entries()].map(([item, g]) => ({
    item, receitas: g.receitas || null, despesas: g.despesas || null, resultado: r2(g.receitas - g.despesas),
    participacao: g.despesas && totalDespesas ? Math.round((10000 * g.despesas) / totalDespesas) / 100 : null,
  })).sort((a, b) => Number(b.despesas ?? -1) - Number(a.despesas ?? -1) || Number(b.receitas ?? 0) - Number(a.receitas ?? 0));
}

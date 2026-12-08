// Gestão › Compras (2026-12-03; The Manuscript, 03_APLICACAO_WEB/21_COMPRAS.md): as contas da tela sobre o retrato das compras de
// material (formato 2, conferido pela comprasApi antes de gravar). Portadas da aba Compras do /MKI do ledur-dashboard-financeiro
// (public/js/mki/compras.js, PR #37 do Samuel), com as mesmas regras. Tudo roda no navegador, sobre o retrato já lido; sem Firebase:
// testado em tests/compras.test.ts.

/** Linha de gasto: [mes, empresa, categoria, fornecedor, tipo, produto, valor, quantidade, linhas de nota]. */
export type Item = [number, number, number, number, number, number, number, number, number];
/** Linha de preço: [produto, empresa, fornecedor, mes, quantidade, valor]. */
export type Preco = [number, number, number, number, number, number];

export type Retrato = {
  versao: 2;
  geradoEm: string;
  dadosAte: string;
  meses: number[];
  mesesPreco: number[];
  mesParcial: number | null;
  ultimoMesFechado: number;
  empresas: string[];
  tiposGasto: string[];
  regimes: string[];
  categorias: string[];
  fornecedores: Array<{ nome: string; documento: string; uf?: string | null; regime: number; fonteRegime?: string | null }>;
  produtos: Array<{ nome: string; unidade?: string | null; categoria: number }>;
  itens: Item[];
  precos: Preco[];
  notas: string[];
};

export const C = { MES: 0, EMPRESA: 1, CATEGORIA: 2, FORNECEDOR: 3, TIPO: 4, PRODUTO: 5, VALOR: 6, QUANTIDADE: 7, ITENS: 8 } as const;
export const P = { PRODUTO: 0, EMPRESA: 1, FORNECEDOR: 2, MES: 3, QUANTIDADE: 4, VALOR: 5 } as const;
export const LIMITE_LISTA = 12;
export const INICIO_TABELA = 25;
export const PASSO_TABELA = 50;

export type BasePreco = '3m' | 'ini' | '12m' | '6min';
export type Direcao = 'up' | 'dn' | 'all';
export type Ordem = 'nome' | 'regime' | 'uf' | 'gasto' | 'meses' | 'ultimo';
/** Ordem da tabela de preços. Efeito, variação e diferença contam com o sinal: aumento é positivo, queda é negativa. */
export type OrdemPreco = 'efeito' | 'variacao' | 'diferenca' | 'antes' | 'agora' | 'gasto' | 'nome' | 'categoria' | 'unidade';

/** Filtros do topo (valem para todos os quadros) e os controles de cada quadro. */
export type Filtro = {
  de: number; ate: number; empresa: number | null; tipo: number | null; categoria: number | null; fornecedor: number | null;
  precoMes: number; precoBase: BasePreco; precoDirecao: Direcao; precoSel: number | null;
  /** Ordem da tabela de preços e os limites (variação em fração com sinal, 0,1 = +10% e -0,1 = -10%; gasto em R$ no mês); null = sem limite. */
  precoOrdem: OrdemPreco; precoDesc: boolean; precoVarMin: number | null; precoVarMax: number | null; precoGastoMin: number | null;
  regime: number | null; ordem: Ordem; ordemDesc: boolean;
};

export const filtroInicial = (d: Retrato): Filtro => ({
  de: d.meses[0], ate: d.meses[d.meses.length - 1], empresa: null, tipo: null, categoria: null, fornecedor: null,
  precoMes: d.ultimoMesFechado, precoBase: '3m', precoDirecao: 'up', precoSel: null,
  precoOrdem: 'efeito', precoDesc: true, precoVarMin: null, precoVarMax: null, precoGastoMin: null,
  regime: null, ordem: 'gasto', ordemDesc: true,
});

/** Ordens que contam com o sinal (aumento positivo, queda negativa). */
export const ORDEM_PRECO_SINAL: readonly OrdemPreco[] = ['efeito', 'variacao', 'diferenca'];

/** Sentido inicial de uma ordem: texto de A a Z; números do maior para o menor, menos efeito, variação e diferença em Quedas,
 *  que começam pela maior queda (o valor mais negativo). */
export const descPadrao = (ordem: OrdemPreco, direcao: Direcao) => !ORDEM_PRECO_TEXTO.includes(ordem)
  && !(direcao === 'dn' && ORDEM_PRECO_SINAL.includes(ordem));

/** Ordem ou limite da tabela de preços fora do padrão (mostra "Limpar" no quadro). */
export const temFiltroPreco = (f: Filtro) => f.precoOrdem !== 'efeito' || f.precoDesc !== descPadrao('efeito', f.precoDirecao)
  || f.precoVarMin !== null || f.precoVarMax !== null || f.precoGastoMin !== null;

/** Algum filtro do topo fora do padrão (mostra "Limpar filtros"). */
export const temFiltro = (d: Retrato, f: Filtro) => f.de !== d.meses[0] || f.ate !== d.meses[d.meses.length - 1]
  || f.empresa !== null || f.tipo !== null || f.categoria !== null || f.fornecedor !== null || f.regime !== null;

/** Retrato que a tela sabe desenhar (a Function já confere o resto antes de gravar). */
export const retratoValido = (r: unknown): r is Retrato => {
  const x = r as Partial<Retrato> | null;
  return Boolean(x) && x!.versao === 2
    && (['meses', 'mesesPreco', 'empresas', 'tiposGasto', 'regimes', 'categorias', 'fornecedores', 'produtos', 'itens', 'precos', 'notas'] as const)
      .every((campo) => Array.isArray(x![campo]))
    && x!.meses!.length > 0;
};

type Pular = 'periodo' | 'empresa' | 'categoria' | 'fornecedor' | 'tipo';

/** Linhas de gasto que passam nos filtros; `pular` ignora filtros (o gráfico mensal mostra todos os meses, por exemplo). */
export function linhas(d: Retrato, f: Filtro, pular: Pular[] = []): Item[] {
  const ignora = new Set(pular);
  return d.itens.filter((r) => (ignora.has('periodo') || (r[C.MES] >= f.de && r[C.MES] <= f.ate))
    && (ignora.has('empresa') || f.empresa === null || r[C.EMPRESA] === f.empresa)
    && (ignora.has('categoria') || f.categoria === null || r[C.CATEGORIA] === f.categoria)
    && (ignora.has('fornecedor') || f.fornecedor === null || r[C.FORNECEDOR] === f.fornecedor)
    && (ignora.has('tipo') || f.tipo === null || r[C.TIPO] === f.tipo));
}

export function somaPor(rows: Item[], coluna: number): Map<number, number> {
  const mapa = new Map<number, number>();
  for (const r of rows) mapa.set(r[coluna], (mapa.get(r[coluna]) ?? 0) + r[C.VALOR]);
  return mapa;
}
export const total = (rows: Item[]) => rows.reduce((s, r) => s + r[C.VALOR], 0);
const maiorChave = (mapa: Map<number, number>) => [...mapa].sort((a, b) => b[1] - a[1])[0][0];

/** Ordem decrescente, só valores positivos. */
export const ordenado = (mapa: Map<number, number>) => [...mapa].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);

/* ---------- quadro 1: gasto ---------- */

export function resumoGasto(d: Retrato, f: Filtro) {
  const rows = linhas(d, f);
  const porMes = somaPor(rows, C.MES);
  const fechados = d.meses.filter((m) => m >= f.de && m <= f.ate && m !== d.mesParcial);
  const gastoFechados = fechados.reduce((s, m) => s + (porMes.get(m) ?? 0), 0);
  let maiorMes: number | null = null;
  for (const [m, v] of porMes) if (maiorMes === null || v > porMes.get(maiorMes)!) maiorMes = m;
  return {
    gasto: total(rows),
    itensDeNota: rows.reduce((s, r) => s + r[C.ITENS], 0),
    mediaFechados: fechados.length ? gastoFechados / fechados.length : 0,
    mesesFechados: fechados.length,
    maiorMes, valorMaiorMes: maiorMes === null ? 0 : porMes.get(maiorMes)!,
    fornecedores: new Set(rows.map((r) => r[C.FORNECEDOR])).size,
  };
}

/** Gasto de cada mês por empresa (todos os meses do retrato, seguindo os demais filtros). */
export function mensalPorEmpresa(d: Retrato, f: Filtro) {
  const porMes = d.meses.map(() => d.empresas.map(() => 0));
  for (const r of linhas(d, f, ['periodo'])) porMes[d.meses.indexOf(r[C.MES])][r[C.EMPRESA]] += r[C.VALOR];
  return d.meses.map((mes, i) => ({ mes, porEmpresa: porMes[i], total: porMes[i].reduce((a, b) => a + b, 0) }));
}

/* ---------- quadro 2: categoria de material com maior gasto ---------- */

export function rankingMaterial(d: Retrato, f: Filtro) {
  const material = d.tiposGasto.indexOf('Material');
  const rows = linhas(d, f, ['categoria', 'tipo']).filter((r) => r[C.TIPO] === material);
  const gasto = total(rows);
  const ordem = ordenado(somaPor(rows, C.CATEGORIA));
  const porMes = new Map<number, number[]>();
  for (const r of linhas(d, f, ['categoria', 'tipo', 'periodo'])) {
    if (r[C.TIPO] !== material) continue;
    if (!porMes.has(r[C.CATEGORIA])) porMes.set(r[C.CATEGORIA], d.meses.map(() => 0));
    porMes.get(r[C.CATEGORIA])![d.meses.indexOf(r[C.MES])] += r[C.VALOR];
  }
  let acumulado = 0;
  const linhasTabela = ordem.slice(0, LIMITE_LISTA).map(([chave, valor], i) => {
    acumulado += valor;
    return { chave, valor, posicao: i + 1, acumulado: gasto ? acumulado / gasto : 0, meses: porMes.get(chave) ?? d.meses.map(() => 0) };
  });
  // Categoria escolhida fora das 12 maiores: aparece logo abaixo, com a posição dela.
  const posSel = f.categoria === null ? -1 : ordem.findIndex(([c]) => c === f.categoria);
  const foraDoTopo = posSel >= LIMITE_LISTA ? { chave: ordem[posSel][0], valor: ordem[posSel][1], posicao: posSel + 1, acumulado: null, meses: porMes.get(ordem[posSel][0]) ?? d.meses.map(() => 0) } : null;
  const resto = gasto - acumulado - (foraDoTopo?.valor ?? 0);
  return {
    gasto, topo: ordem[0] ?? null, linhas: linhasTabela, foraDoTopo,
    demais: resto > 0.5 ? { quantidade: ordem.length - LIMITE_LISTA - (foraDoTopo ? 1 : 0), valor: resto } : null,
  };
}

/* ---------- produtos da seleção ---------- */

export function produtosDaSelecao(d: Retrato, f: Filtro, busca: string) {
  const rows = linhas(d, f);
  const gasto = total(rows);
  const acc = new Map<number, { chave: number; valor: number; quantidade: number; fornecedores: Map<number, number>; categorias: Map<number, number>; meses: number[] }>();
  for (const r of rows) {
    let a = acc.get(r[C.PRODUTO]);
    if (!a) { a = { chave: r[C.PRODUTO], valor: 0, quantidade: 0, fornecedores: new Map(), categorias: new Map(), meses: d.meses.map(() => 0) }; acc.set(r[C.PRODUTO], a); }
    a.valor += r[C.VALOR];
    a.quantidade += r[C.QUANTIDADE];
    a.fornecedores.set(r[C.FORNECEDOR], (a.fornecedores.get(r[C.FORNECEDOR]) ?? 0) + r[C.VALOR]);
    a.categorias.set(r[C.CATEGORIA], (a.categorias.get(r[C.CATEGORIA]) ?? 0) + r[C.VALOR]);
    a.meses[d.meses.indexOf(r[C.MES])] += r[C.VALOR];
  }
  const termo = semAcento(busca.trim());
  const lista = [...acc.values()]
    .filter((a) => !termo || semAcento(d.produtos[a.chave].nome).includes(termo))
    .sort((a, b) => b.valor - a.valor)
    .map((a) => ({
      chave: a.chave, valor: a.valor, quantidade: a.quantidade, precoMedio: a.quantidade > 0 ? a.valor / a.quantidade : null,
      participacao: gasto ? a.valor / gasto : 0, fornecedor: maiorChave(a.fornecedores), outrosFornecedores: a.fornecedores.size - 1,
      categoria: maiorChave(a.categorias), meses: a.meses,
    }));
  return { gasto, quantidadeProdutos: acc.size, lista };
}

/* ---------- quadro 3: aumento de preços ---------- */

/** Preço médio por produto e mês ([quantidade, valor]), ponderado pela quantidade, seguindo empresa, categoria e fornecedor. */
export function seriePrecos(d: Retrato, f: Filtro) {
  const series = new Map<number, Map<number, [number, number]>>();
  for (const r of d.precos) {
    if (f.empresa !== null && r[P.EMPRESA] !== f.empresa) continue;
    if (f.fornecedor !== null && r[P.FORNECEDOR] !== f.fornecedor) continue;
    if (f.categoria !== null && d.produtos[r[P.PRODUTO]].categoria !== f.categoria) continue;
    let porMes = series.get(r[P.PRODUTO]);
    if (!porMes) { porMes = new Map(); series.set(r[P.PRODUTO], porMes); }
    const a = porMes.get(r[P.MES]) ?? [0, 0];
    a[0] += r[P.QUANTIDADE];
    a[1] += r[P.VALOR];
    porMes.set(r[P.MES], a);
  }
  return series;
}

/** Preço de comparação: média dos 3 meses anteriores, primeira compra do ano, o mesmo mês do ano anterior ou o menor preço médio
 *  mensal dos 6 meses anteriores (a referência da regra de cotação de Compras, 2026-12-08). */
export function precoBase(d: Retrato, base: BasePreco, porMes: Map<number, [number, number]>, mes: number): number | null {
  const meses = d.mesesPreco;
  const i = meses.indexOf(mes);
  if (base === '6min') {
    let menor: number | null = null;
    for (const anterior of meses.slice(Math.max(0, i - 6), i)) {
      const a = porMes.get(anterior);
      if (a && a[0] && (menor === null || a[1] / a[0] < menor)) menor = a[1] / a[0];
    }
    return menor;
  }
  if (base === '3m') {
    let q = 0;
    let v = 0;
    for (const anterior of meses.slice(Math.max(0, i - 3), i)) {
      const a = porMes.get(anterior);
      if (a && a[0]) { q += a[0]; v += a[1]; }
    }
    return q ? v / q : null;
  }
  if (base === '12m') {
    const a = porMes.get(mes - 100);
    return a && a[0] ? a[1] / a[0] : null;
  }
  for (const anterior of meses.slice(0, i)) {
    if (anterior < d.meses[0]) continue;
    const a = porMes.get(anterior);
    if (a && a[0]) return a[1] / a[0];
  }
  return null;
}

export function analisePrecos(d: Retrato, f: Filtro, busca: string) {
  const series = seriePrecos(d, f);
  const lista: Array<{ chave: number; preco: number; base: number; diferenca: number; valor: number; variacao: number; efeito: number; porMes: Map<number, [number, number]> }> = [];
  for (const [chave, porMes] of series) {
    const a = porMes.get(f.precoMes);
    if (!a || !a[0]) continue;
    const base = precoBase(d, f.precoBase, porMes, f.precoMes);
    if (!base) continue;
    const preco = a[1] / a[0];
    lista.push({ chave, preco, base, diferenca: preco - base, valor: a[1], variacao: preco / base - 1, efeito: (preco - base) * a[0], porMes });
  }
  const sobe = lista.filter((x) => x.efeito > 0.005);
  const desce = lista.filter((x) => x.efeito < -0.005);
  const efeitoSobe = sobe.reduce((s, x) => s + x.efeito, 0);
  const efeitoDesce = desce.reduce((s, x) => s + x.efeito, 0);
  const termo = semAcento(busca.trim());
  const nome = (x: { chave: number }) => d.produtos[x.chave].nome;
  const filtrados = (f.precoDirecao === 'up' ? sobe : f.precoDirecao === 'dn' ? desce : lista)
    .filter((x) => !termo || semAcento(nome(x)).includes(termo))
    .filter((x) => (f.precoVarMin === null || x.variacao >= f.precoVarMin - 1e-9)
      && (f.precoVarMax === null || x.variacao <= f.precoVarMax + 1e-9)
      && (f.precoGastoMin === null || x.valor >= f.precoGastoMin));
  // O ranking (barras) é sempre pelo tamanho do efeito; a tabela segue a ordem escolhida, com o nome desempatando.
  const ranking = [...filtrados].sort((a, b) => Math.abs(b.efeito) - Math.abs(a.efeito));
  const chaveOrdem: Record<OrdemPreco, (x: (typeof lista)[number]) => number | string> = {
    efeito: (x) => x.efeito, variacao: (x) => x.variacao, diferenca: (x) => x.diferenca,
    antes: (x) => x.base, agora: (x) => x.preco, gasto: (x) => x.valor, nome,
    categoria: (x) => d.categorias[d.produtos[x.chave].categoria] ?? '', unidade: (x) => d.produtos[x.chave].unidade ?? '',
  };
  const chave = chaveOrdem[f.precoOrdem];
  const visiveis = [...filtrados].sort((a, b) => {
    const x = chave(a);
    const y = chave(b);
    const c = typeof x === 'string' ? x.localeCompare(String(y), 'pt-BR') : x - (y as number);
    return (f.precoDesc ? -c : c) || nome(a).localeCompare(nome(b), 'pt-BR');
  });
  // O produto escolhido para o histórico: o clicado, se ainda está na lista; senão, o primeiro do ranking.
  const selecionado = visiveis.some((x) => x.chave === f.precoSel) ? f.precoSel : (ranking[0]?.chave ?? null);
  return {
    comparados: lista.length, subiram: sobe.length, cairam: desce.length, efeitoSobe, efeitoDesce, efeito: efeitoSobe + efeitoDesce,
    ranking, visiveis, selecionado, serieSelecionada: selecionado === null ? null : series.get(selecionado) ?? null,
  };
}

/* ---------- desempenho de Compras ---------- */

/** Os indicadores da gestão de Compras no período e nos filtros do topo, mês a mês:
 *  - acima: quanto se pagou acima do menor preço médio mensal dos 6 meses anteriores (só o que passou dele; `comparavel` é o
 *    gasto dos produtos que têm esse preço). Fica fora o produto cujo preço ficou 3 vezes ou mais longe do menor, que costuma
 *    ser erro de unidade, como na conta da apresentação de 2026-12-08;
 *  - altas e quedas: o efeito no mês contra a média dos 3 meses anteriores, como no quadro de preços. */
export function desempenho(d: Retrato, f: Filtro) {
  const series = seriePrecos(d, f);
  const meses = d.meses.filter((m) => m >= f.de && m <= f.ate);
  const porMes = meses.map((mes) => ({ mes, comparavel: 0, acima: 0, altas: 0, quedas: 0 }));
  const porProduto = new Map<number, number>();
  const porCategoria = new Map<number, number>();
  for (const [produto, serie] of series) {
    meses.forEach((mes, k) => {
      const a = serie.get(mes);
      if (!a || !a[0]) return;
      const preco = a[1] / a[0];
      const menor = precoBase(d, '6min', serie, mes);
      if (menor && Math.max(preco, menor) / Math.min(preco, menor) < 3) {
        porMes[k].comparavel += a[1];
        if (preco > menor) {
          const acima = (preco - menor) * a[0];
          porMes[k].acima += acima;
          porProduto.set(produto, (porProduto.get(produto) ?? 0) + acima);
          const categoria = d.produtos[produto].categoria;
          porCategoria.set(categoria, (porCategoria.get(categoria) ?? 0) + acima);
        }
      }
      const media = precoBase(d, '3m', serie, mes);
      if (media) {
        const efeito = (preco - media) * a[0];
        if (efeito > 0) porMes[k].altas += efeito; else porMes[k].quedas += efeito;
      }
    });
  }
  const soma = (campo: 'comparavel' | 'acima' | 'altas' | 'quedas') => porMes.reduce((s, m) => s + m[campo], 0);
  return {
    porMes, comparavel: soma('comparavel'), acima: soma('acima'), altas: soma('altas'), quedas: soma('quedas'),
    produtos: ordenado(porProduto), categorias: ordenado(porCategoria),
  };
}

/** Peso do principal fornecedor nas maiores categorias de material da seleção. Ignora o filtro de fornecedor, que daria 100%. */
export function principalFornecedor(d: Retrato, f: Filtro, quantas = 5) {
  const material = d.tiposGasto.indexOf('Material');
  const rows = linhas(d, f, ['tipo', 'fornecedor']).filter((r) => r[C.TIPO] === material);
  const porCategoria = new Map<number, Map<number, number>>();
  for (const r of rows) {
    if (!porCategoria.has(r[C.CATEGORIA])) porCategoria.set(r[C.CATEGORIA], new Map());
    const forn = porCategoria.get(r[C.CATEGORIA])!;
    forn.set(r[C.FORNECEDOR], (forn.get(r[C.FORNECEDOR]) ?? 0) + r[C.VALOR]);
  }
  return ordenado(somaPor(rows, C.CATEGORIA)).slice(0, quantas).map(([categoria, valor]) => {
    const forn = ordenado(porCategoria.get(categoria)!);
    return { categoria, valor, fornecedor: forn[0][0], participacao: forn[0][1] / valor, fornecedores: forn.length };
  });
}

/** Preço de cada mês da série (null sem compra), até o mês analisado. */
export const precosPorMes = (meses: number[], porMes: Map<number, [number, number]>) =>
  meses.map((m) => { const a = porMes.get(m); return a && a[0] ? a[1] / a[0] : null; });

/* ---------- quadro 4: fornecedores ---------- */

export function fornecedoresDaSelecao(d: Retrato, f: Filtro, busca: string) {
  const rows = linhas(d, f);
  const gasto = total(rows);
  const porRegime = d.regimes.map(() => ({ valor: 0, fornecedores: new Set<number>() }));
  const acc = new Map<number, { chave: number; gasto: number; empresas: Map<number, number>; categorias: Map<number, number>; meses: Set<number>; ultimo: number }>();
  for (const r of rows) {
    const forn = d.fornecedores[r[C.FORNECEDOR]];
    porRegime[forn.regime].valor += r[C.VALOR];
    porRegime[forn.regime].fornecedores.add(r[C.FORNECEDOR]);
    let a = acc.get(r[C.FORNECEDOR]);
    if (!a) { a = { chave: r[C.FORNECEDOR], gasto: 0, empresas: new Map(), categorias: new Map(), meses: new Set(), ultimo: 0 }; acc.set(r[C.FORNECEDOR], a); }
    a.gasto += r[C.VALOR];
    a.empresas.set(r[C.EMPRESA], (a.empresas.get(r[C.EMPRESA]) ?? 0) + r[C.VALOR]);
    a.categorias.set(r[C.CATEGORIA], (a.categorias.get(r[C.CATEGORIA]) ?? 0) + r[C.VALOR]);
    a.meses.add(r[C.MES]);
    if (r[C.MES] > a.ultimo) a.ultimo = r[C.MES];
  }
  const termo = semAcento(busca.trim());
  const termoDoc = termo.replace(/[./\-\s]/g, '');
  const chaveOrdem: Record<Ordem, (x: { chave: number; gasto: number; meses: Set<number>; ultimo: number }) => string | number> = {
    nome: (x) => d.fornecedores[x.chave].nome,
    regime: (x) => d.regimes[d.fornecedores[x.chave].regime],
    uf: (x) => d.fornecedores[x.chave].uf ?? '',
    gasto: (x) => x.gasto,
    meses: (x) => x.meses.size,
    ultimo: (x) => x.ultimo,
  };
  const chave = chaveOrdem[f.ordem];
  const lista = [...acc.values()]
    .filter((x) => f.regime === null || d.fornecedores[x.chave].regime === f.regime)
    .filter((x) => {
      if (!termo) return true;
      const forn = d.fornecedores[x.chave];
      return semAcento(forn.nome).includes(termo) || Boolean(termoDoc && forn.documento.toLowerCase().includes(termoDoc));
    })
    .sort((a, b) => {
      const x = chave(a);
      const y = chave(b);
      const c = typeof x === 'string' ? x.localeCompare(String(y), 'pt-BR') : x - (y as number);
      return f.ordemDesc ? -c : c;
    })
    .map((x) => ({
      chave: x.chave, gasto: x.gasto, participacao: gasto ? x.gasto / gasto : 0,
      empresas: [...x.empresas].sort((a, b) => b[1] - a[1]).map(([e]) => e), categoria: maiorChave(x.categorias), meses: x.meses.size, ultimo: x.ultimo,
    }));
  const totalRegimes = porRegime.reduce((s, r) => s + r.valor, 0);
  return {
    gasto, maxGasto: Math.max(1, ...[...acc.values()].map((x) => x.gasto)), lista,
    porRegime: porRegime.map((r, i) => ({ regime: i, valor: r.valor, fornecedores: r.fornecedores.size, participacao: totalRegimes ? r.valor / totalRegimes : 0 })),
  };
}

/** As ordens de texto começam crescentes; as de número, decrescentes. */
export const ORDEM_TEXTO: readonly Ordem[] = ['nome', 'regime', 'uf'];
export const ORDEM_PRECO_TEXTO: readonly OrdemPreco[] = ['nome', 'categoria', 'unidade'];

/* ---------- formatação ---------- */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfQtd = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const inteiro = (v: number) => nf0.format(v);
export const quantidade = (v: number) => nfQtd.format(v);
export const decimal2 = (v: number) => nf2.format(v);
export const reais = (v: number) => `R$ ${nf0.format(Math.round(v))}`;
export const reais2 = (v: number) => `R$ ${nf2.format(v)}`;
export const pct = (v: number) => `${nf1.format(100 * v)}%`;
export const pctSinal = (v: number) => `${v > 0 ? '+' : ''}${nf1.format(100 * v)}%`;
export const reaisCurto = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1e6) return `R$ ${nf2.format(v / 1e6)} mi`;
  if (abs >= 1e3) return `R$ ${nf0.format(v / 1e3)} mil`;
  return reais(v);
};
export const efeitoTexto = (v: number) => `${v >= 0 ? '+' : '-'}${reais(Math.abs(v))}`;
export const rotuloMes = (m: number) => `${MESES[(m % 100) - 1]}/${Math.floor(m / 100)}`;
export const rotuloMesCurto = (m: number) => MESES[(m % 100) - 1];
export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** CNPJ com pontuação (também o alfanumérico); "CPF oculto" como veio. */
export const documentoTexto = (doc: string) => (/^[0-9A-Z]{14}$/.test(doc) ? `${doc.slice(0, 2)}.${doc.slice(2, 5)}.${doc.slice(5, 8)}/${doc.slice(8, 12)}-${doc.slice(12)}` : doc);

/** Escala com 4 ou 5 linhas em valores redondos (1, 2, 2,5 ou 5 × 10ⁿ). */
export function escalaRedonda(max: number): number[] {
  const alvo = Math.max(1, max);
  const magnitude = 10 ** Math.floor(Math.log10(alvo / 4));
  const passo = [1, 2, 2.5, 5, 10].map((x) => x * magnitude).find((p) => p * 4 >= alvo)!;
  const linhas: number[] = [];
  for (let v = 0; v < alvo + passo * 0.001; v += passo) linhas.push(v);
  if (linhas[linhas.length - 1] < alvo) linhas.push(linhas[linhas.length - 1] + passo);
  return linhas;
}

/** Texto da falha da Function para quem usa a tela. */
export function mensagemDeErro(error: unknown): string {
  const code = String((error as { code?: unknown })?.code ?? '').replace(/^functions\//, '');
  const message = String((error as { message?: unknown })?.message ?? '');
  if (code === 'not-found') return message || 'Ainda não há retrato de compras.';
  if (code === 'permission-denied') return 'Você não tem acesso a esta consulta.';
  if (code === 'unauthenticated') return 'Sua sessão expirou. Entre de novo.';
  return 'Não foi possível carregar as compras. Tente de novo; se continuar, avise o responsável pelo sistema.';
}

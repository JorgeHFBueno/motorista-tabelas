// Orçamento Financeiro com dados reais (2026-12-15): as regras puras da matriz de /erp/financeiro/orcamento, sem Firebase, para os
// testes, como o orcamento.ts do ERP do Samuel (FN_Orcamento do Elevor): plano de contas × meses com Orçado / Realizado / Variação %.
// - Contas: as do plano de contas real (erp-catalogos/plano-contas), pela classificação (`conta`), fora as marcadas "Não Considerar no
//   Orçamento" (foraOrcamento); a sintética soma as analíticas abaixo dela pela classificação (1 > 1.1 > 1.1.1).
// - Orçado: erp-orcamento/{ano} (empresa vazia = grupo todo, vale para qualquer empresa do filtro; centro vazio = nenhum).
// - Realizado: erp-indices/realizado-{ano}, a soma pronta dos lançamentos no banco ("MM|empresa|plano|centro", entrada + e saída −);
//   na tela, em módulo, por mês e no total do ano, como o relatório Orçado × Realizado.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

export type ItemPlano = Record<string, string>;
export type LinhaOrcado = { mes: number; empresa: string; plano: string; centro: string; valor: number };
export type FiltroOrcamento = { tipo: 'anual' | 'mes'; ano: string; mes: string; empresa: string; centro: string; soMovimento: boolean };
export type LinhaMatriz = {
  codigo: string; classificacao: string; descricao: string; analitica: boolean; nivel: number;
  /** Um valor por mês de `meses`. */
  orcado: number[]; realizado: number[];
  /** Só analítica: o orçado lançado exatamente para a empresa e o centro do filtro (o que o Editar grava). */
  proprio: number[] | null;
  totalOrcado: number; totalRealizado: number;
};
export type MatrizOrcamento = { ano: number; meses: number[]; linhas: LinhaMatriz[] };

export const MESES_ORCAMENTO = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const zeros = (n: number) => Array.from({ length: n }, () => 0);
const porClassificacao = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

export const filtroOrcamentoPadrao = (dia: string): FiltroOrcamento =>
  ({ tipo: 'anual', ano: dia.slice(0, 4), mes: String(Number(dia.slice(5, 7))), empresa: '', centro: '', soMovimento: false });

/** A matriz do Orçamento Financeiro para o filtro. */
export function matrizOrcamento(f: FiltroOrcamento, planos: ItemPlano[], orcado: LinhaOrcado[], realizado: Record<string, number>): MatrizOrcamento {
  const ano = Number(f.ano);
  const meses = f.tipo === 'mes' ? [Number(f.mes)] : MESES_ORCAMENTO.map((_, i) => i + 1);
  const n = meses.length;
  const contas = planos.filter((c) => c.foraOrcamento !== '1' && c.conta).sort((a, b) => porClassificacao(a.conta, b.conta));
  const linhas: LinhaMatriz[] = contas.map((c) => ({
    codigo: c.codigo, classificacao: c.conta, descricao: c.descricao, analitica: c.analitica === '1', nivel: c.conta.split('.').length - 1,
    orcado: zeros(n), realizado: zeros(n), proprio: c.analitica === '1' ? zeros(n) : null, totalOrcado: 0, totalRealizado: 0,
  }));
  const porCodigo = new Map(linhas.filter((l) => l.analitica).map((l) => [l.codigo, l]));

  for (const o of orcado) {
    const l = porCodigo.get(o.plano);
    const i = meses.indexOf(o.mes);
    if (!l || i < 0) continue;
    if (f.empresa && o.empresa && o.empresa !== f.empresa) continue;
    if (f.centro && o.centro !== f.centro) continue;
    l.orcado[i] += o.valor;
    if (l.proprio && o.empresa === f.empresa && o.centro === f.centro) l.proprio[i] += o.valor;
  }
  // Realizado por mês em módulo (a soma do mês); no total, o módulo da soma do ano.
  const somaMes = new Map<string, number>();
  const somaAno = new Map<string, number>();
  for (const [chave, valor] of Object.entries(realizado)) {
    const [mm, empresa, plano, centro] = chave.split('|');
    const mes = Number(mm);
    if (!meses.includes(mes) || !porCodigo.has(plano)) continue;
    if ((f.empresa && empresa !== f.empresa) || (f.centro && centro !== f.centro)) continue;
    somaMes.set(`${plano}-${mes}`, (somaMes.get(`${plano}-${mes}`) ?? 0) + valor);
    somaAno.set(plano, (somaAno.get(plano) ?? 0) + valor);
  }
  for (const l of linhas) {
    if (!l.analitica) continue;
    l.realizado = meses.map((m) => r2(Math.abs(somaMes.get(`${l.codigo}-${m}`) ?? 0)));
    l.totalOrcado = r2(l.orcado.reduce((a, b) => a + b, 0));
    l.totalRealizado = r2(Math.abs(somaAno.get(l.codigo) ?? 0));
  }
  // Sintéticas: somam as analíticas abaixo delas (prefixo da classificação).
  const sinteticas = new Map(linhas.filter((l) => !l.analitica).map((l) => [l.classificacao, l]));
  for (const l of linhas) {
    if (!l.analitica) continue;
    const partes = l.classificacao.split('.');
    for (let k = partes.length - 1; k >= 1; k--) {
      const pai = sinteticas.get(partes.slice(0, k).join('.'));
      if (!pai) continue;
      for (let i = 0; i < n; i++) { pai.orcado[i] += l.orcado[i]; pai.realizado[i] += l.realizado[i]; }
      pai.totalOrcado += l.totalOrcado; pai.totalRealizado += l.totalRealizado;
    }
  }
  for (const l of linhas) {
    l.orcado = l.orcado.map(r2); l.realizado = l.realizado.map(r2);
    if (l.proprio) l.proprio = l.proprio.map(r2);
    l.totalOrcado = r2(l.totalOrcado); l.totalRealizado = r2(l.totalRealizado);
  }
  const lista = f.soMovimento ? linhas.filter((l) => l.totalOrcado || l.totalRealizado || l.orcado.some(Boolean) || l.realizado.some(Boolean)) : linhas;
  return { ano, meses, linhas: lista };
}

export const variacaoOrcamento = (orcado: number, realizado: number) => (orcado ? ((realizado - orcado) / orcado) * 100 : 0);

/** Valor digitado no Editar ("1.234,56" ou "1234.56"); vazio = 0; inválido = NaN. */
export function valorOrcado(texto: string) {
  const t = texto.trim();
  if (!t) return 0;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? r2(n) : NaN;
}

/** O pedido do Gravar (erpOrcamentoGravar): os valores que mudaram, das analíticas, para a empresa e o centro do filtro; vazio ou zero
 * apaga. `null` quando nada mudou; a mensagem quando um valor não é número. */
export function pedidoDoOrcamento(m: MatrizOrcamento, f: FiltroOrcamento, edicao: Record<string, string>):
  { ano: number; empresa: string; centro: string; valores: Array<{ plano: string; mes: number; valor: number }> } | string | null {
  const valores: Array<{ plano: string; mes: number; valor: number }> = [];
  for (const l of m.linhas) {
    if (!l.proprio) continue;
    for (const [i, mes] of m.meses.entries()) {
      const texto = edicao[`${l.codigo}-${mes}`];
      if (texto === undefined) continue;
      const valor = valorOrcado(texto);
      if (Number.isNaN(valor) || valor < 0) return `Valor inválido: "${texto}" (${l.descricao}, ${MESES_ORCAMENTO[mes - 1]}).`;
      if (valor !== l.proprio[i]) valores.push({ plano: l.codigo, mes, valor });
    }
  }
  return valores.length ? { ano: m.ano, empresa: f.empresa, centro: f.centro, valores } : null;
}

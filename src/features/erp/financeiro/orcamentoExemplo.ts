import { CONTAS_BANCO, MOVIMENTOS_BANCO } from './fluxoExemplo';
import { TITULOS_EXEMPLO } from './titulosExemplo';

// Orçamento Financeiro do ERP em demonstração (2026-11-30), como o do ERP do Samuel (server/src/erp/orcamento.ts, tela
// FN_Orcamento do Elevor): matriz plano de contas × meses com Orçado / Realizado / Variação %.
// - Orçado: os lançamentos de orçamento de exemplo (ano, mês, empresa, conta, centro e valor; empresa vazia = grupo todo,
//   vale para qualquer empresa do filtro).
// - Realizado: a regra do relatório Orçado × Realizado do ERP, regime de caixa: as baixas dos títulos (com o sinal do tipo,
//   rateadas pelo plano de contas do título) e os lançamentos no banco com plano de contas, pelo mês; em módulo.
// - Conta sintética soma as analíticas abaixo dela pela classificação (4 > 4.4 > 4.4.01). Contas "Não Considerar no Painel
//   Orçamento" (adiantamentos e empréstimos) ficam fora.
// Os dados de exemplo dos títulos e do banco começam em outubro de 2026, por isso o realizado só aparece de outubro em diante.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type ContaOrcamento = { id: number; classificacao: string; descricao: string; analitica: boolean; foraOrcamento?: boolean };
export type LancamentoOrcamento = { ano: number; mes: number; empresa: number | null; conta: number; centro: string | null; valor: number };
export type FiltroOrcamento = { tipo: 'anual' | 'mes'; ano: string; mes: string; empresa: string; centro: string; soMovimento: boolean };
export type LinhaOrcamento = {
  id: number; classificacao: string; descricao: string; analitica: boolean; nivel: number;
  /** Um valor por mês de `meses`. */
  orcado: number[]; realizado: number[];
  /** Só analítica: o orçado lançado exatamente para a empresa e o centro do filtro (o que o Editar grava). */
  proprio: number[] | null;
  totalOrcado: number; totalRealizado: number;
};
export type MatrizOrcamento = { ano: number; meses: number[]; linhas: LinhaOrcamento[] };

export const MESES_ORCAMENTO = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const r2 = (v: number) => Math.round(v * 100) / 100;
const zeros = (n: number) => Array.from({ length: n }, () => 0);

const conta = (id: number, classificacao: string, descricao: string, analitica = true, foraOrcamento = false): ContaOrcamento =>
  ({ id, classificacao, descricao, analitica, ...(foraOrcamento ? { foraOrcamento } : {}) });
/** O plano de contas dos títulos, do banco e das projeções de exemplo, com as sintéticas que faltavam. */
export const PLANO_ORCAMENTO: ContaOrcamento[] = [
  conta(1, '1', 'RECEITAS', false), conta(2, '1.1', 'RECEITAS OPERACIONAIS', false), conta(3, '1.1.01', 'VENDAS DE PRÉ-FABRICADOS'),
  conta(4, '1.2', 'RECEITAS FINANCEIRAS', false), conta(5, '1.2.01', 'RENDIMENTOS DE APLICAÇÃO'),
  conta(6, '1.3', 'ADIANTAMENTOS E EMPRÉSTIMOS', false, true), conta(7, '1.3.01', 'ADIANTAMENTOS A FORNECEDORES', true, true),
  conta(8, '1.3.02', 'EMPRÉSTIMOS A TERCEIROS', true, true),
  conta(9, '2', 'CUSTOS DE PRODUÇÃO', false), conta(10, '2.1', 'MATERIAIS', false), conta(11, '2.1.01', 'MATÉRIA-PRIMA'),
  conta(12, '2.1.02', 'AÇO PARA ARMAÇÃO'), conta(13, '2.2', 'ADIANTAMENTOS RECEBIDOS', false, true),
  conta(14, '2.2.01', 'ADIANTAMENTOS DE CLIENTES', true, true),
  conta(15, '3', 'DESPESAS OPERACIONAIS', false), conta(16, '3.1', 'MANUTENÇÃO', false), conta(17, '3.1.04', 'MANUTENÇÃO DE MÁQUINAS'),
  conta(18, '3.2', 'COMPRAS', false), conta(19, '3.2.05', 'MATERIAL DE USO E CONSUMO'), conta(20, '3.2.09', 'FRETES SOBRE COMPRAS'),
  conta(21, '4', 'DESPESAS ADMINISTRATIVAS', false), conta(22, '4.1', 'PESSOAL', false), conta(23, '4.1.01', 'SALÁRIOS E ENCARGOS'),
  conta(24, '4.2', 'UTILIDADES', false), conta(25, '4.2.03', 'ENERGIA ELÉTRICA'), conta(26, '4.3', 'TRIBUTOS', false),
  conta(27, '4.3.01', 'IMPOSTOS SOBRE VENDAS'), conta(28, '4.4', 'DESPESAS FINANCEIRAS', false), conta(29, '4.4.01', 'TARIFAS BANCÁRIAS'),
  conta(30, '4.4.02', 'IOF'),
];
/** Conta do plano pelo texto usado nos títulos e no banco ("4.4.01 - TARIFAS BANCÁRIAS"). */
const contaDoPlano = (plano: string) => PLANO_ORCAMENTO.find((c) => `${c.classificacao} - ${c.descricao}` === plano);

/** Orçamento mensal de exemplo de 2026: [classificação, empresa, centro, valor por mês]. A folha de dezembro leva o 13º. */
const BASES: Array<[string, number | null, string, number]> = [
  ['1.1.01', 1, 'OBRAS', 55000], ['1.2.01', 1, 'ADMINISTRATIVO', 1200],
  ['2.1.01', 1, 'FÁBRICA', 30000], ['2.1.01', 2, 'FÁBRICA', 22000], ['2.1.02', 1, 'FÁBRICA', 60000], ['2.1.02', 2, 'FÁBRICA', 18000],
  ['3.1.04', 1, 'FÁBRICA', 2000], ['3.2.05', 1, 'FÁBRICA', 5000], ['3.2.05', 2, 'FÁBRICA', 400], ['3.2.09', 1, 'FÁBRICA', 2000],
  ['4.1.01', 1, 'ADMINISTRATIVO', 180000], ['4.2.03', 1, 'FÁBRICA', 24000], ['4.3.01', 1, 'ADMINISTRATIVO', 9000],
  ['4.4.01', 1, 'ADMINISTRATIVO', 90], ['4.4.01', 2, 'ADMINISTRATIVO', 60], ['4.4.02', null, 'ADMINISTRATIVO', 20],
];
export const ORCAMENTO_EXEMPLO: LancamentoOrcamento[] = BASES.flatMap(([classificacao, empresa, centro, valor]) => {
  const id = PLANO_ORCAMENTO.find((c) => c.classificacao === classificacao)!.id;
  return MESES_ORCAMENTO.map((_, i) => ({
    ano: 2026, mes: i + 1, empresa, conta: id, centro, valor: classificacao === '4.1.01' && i === 11 ? valor * 1.5 : valor,
  }));
});

type Realizado = { conta: number; empresa: number; centro: string; dia: string; valor: number };
/** O realizado de exemplo (caixa): baixas dos títulos rateadas pelo plano e lançamentos no banco com plano de contas. */
function realizados(): Realizado[] {
  const r: Realizado[] = [];
  for (const t of TITULOS_EXEMPLO) {
    for (const b of t.baixas) {
      for (const rat of t.rateio) {
        const c = contaDoPlano(rat.plano);
        if (c) r.push({ conta: c.id, empresa: t.empresa, centro: rat.centro, dia: b.data, valor: (t.tipo === 'R' ? 1 : -1) * r2((b.valor + b.juros + b.multa - b.desconto) * rat.valor / t.valor) });
      }
    }
  }
  for (const m of MOVIMENTOS_BANCO) {
    const c = m.origem === 'lancamento' ? contaDoPlano(m.plano) : undefined;
    const empresa = CONTAS_BANCO.find((x) => x.conta === m.conta)?.empresa;
    if (c && empresa) r.push({ conta: c.id, empresa, centro: m.centro, dia: m.data, valor: m.valor });
  }
  return r;
}
const REALIZADOS = realizados();

export const filtroOrcamentoPadrao = (dia: string): FiltroOrcamento =>
  ({ tipo: 'anual', ano: dia.slice(0, 4), mes: String(Number(dia.slice(5, 7))), empresa: '', centro: '', soMovimento: false });

/** A matriz do Orçamento Financeiro para o filtro (orcamento.ts do ERP). `lancamentos` = o orçado (o de exemplo ou o editado na tela). */
export function matrizOrcamento(f: FiltroOrcamento, lancamentos: LancamentoOrcamento[] = ORCAMENTO_EXEMPLO): MatrizOrcamento {
  const ano = Number(f.ano);
  const meses = f.tipo === 'mes' ? [Number(f.mes)] : MESES_ORCAMENTO.map((_, i) => i + 1);
  const empresa = f.empresa ? Number(f.empresa) : null;
  const centro = f.centro || null;
  const n = meses.length;
  const contas = PLANO_ORCAMENTO.filter((c) => !c.foraOrcamento);
  const linhas: LinhaOrcamento[] = contas.map((c) => ({
    id: c.id, classificacao: c.classificacao, descricao: c.descricao, analitica: c.analitica, nivel: c.classificacao.split('.').length - 1,
    orcado: zeros(n), realizado: zeros(n), proprio: c.analitica ? zeros(n) : null, totalOrcado: 0, totalRealizado: 0,
  }));
  const porId = new Map(linhas.map((l) => [l.id, l]));

  for (const o of lancamentos) {
    const l = porId.get(o.conta);
    const i = meses.indexOf(o.mes);
    if (!l || i < 0 || o.ano !== ano) continue;
    if (empresa !== null && o.empresa !== null && o.empresa !== empresa) continue;
    if (centro !== null && o.centro !== centro) continue;
    l.orcado[i] += o.valor;
    if (l.proprio && o.empresa === empresa && o.centro === centro) l.proprio[i] += o.valor;
  }
  // Realizado por mês em módulo (abs da soma do mês); no total do ano, abs da soma do ano (como o relatório).
  const somaMes = new Map<string, number>();
  const somaAno = new Map<number, number>();
  for (const x of REALIZADOS) {
    const mes = Number(x.dia.slice(5, 7));
    if (Number(x.dia.slice(0, 4)) !== ano || !meses.includes(mes) || !porId.has(x.conta)) continue;
    if ((empresa !== null && x.empresa !== empresa) || (centro !== null && x.centro !== centro)) continue;
    somaMes.set(`${x.conta}-${mes}`, (somaMes.get(`${x.conta}-${mes}`) ?? 0) + x.valor);
    somaAno.set(x.conta, (somaAno.get(x.conta) ?? 0) + x.valor);
  }
  for (const l of linhas) {
    if (!l.analitica) continue;
    l.realizado = meses.map((m) => r2(Math.abs(somaMes.get(`${l.id}-${m}`) ?? 0)));
    l.totalOrcado = r2(l.orcado.reduce((a, b) => a + b, 0));
    l.totalRealizado = r2(Math.abs(somaAno.get(l.id) ?? 0));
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

/** Gravar do Editar (gravarOrcamento do ERP): o orçado de cada conta analítica/mês para a empresa e o centro do filtro
 * (vazio = grupo todo / sem centro). Valor vazio ou zero apaga. Devolve a lista nova; quem chama decide onde guardar. */
export function gravarOrcamento(
  lancamentos: LancamentoOrcamento[], f: FiltroOrcamento, valores: Array<{ conta: number; mes: number; valor: string }>,
): { lancamentos: LancamentoOrcamento[]; gravados: number; apagados: number } | { erro: string } {
  const ano = Number(f.ano);
  const empresa = f.empresa ? Number(f.empresa) : null;
  const centro = f.centro || null;
  const itens = valores.map((v) => ({ ...v, numero: valorOrcado(v.valor) }));
  const ruim = itens.find((i) => Number.isNaN(i.numero) || i.numero < 0);
  if (ruim) return { erro: `Valor inválido: "${ruim.valor}" (${MESES_ORCAMENTO[ruim.mes - 1]}).` };
  const sintetica = itens.map((i) => PLANO_ORCAMENTO.find((c) => c.id === i.conta)).find((c) => !c || !c.analitica);
  if (sintetica) return { erro: `A conta ${sintetica.descricao} é sintética: o orçado dela é a soma das analíticas.` };
  const mesma = (o: LancamentoOrcamento, conta: number, mes: number) => o.ano === ano && o.mes === mes && o.empresa === empresa && o.conta === conta && o.centro === centro;
  let lista = [...lancamentos];
  let gravados = 0;
  let apagados = 0;
  for (const i of itens) {
    const existia = lista.some((o) => mesma(o, i.conta, i.mes));
    lista = lista.filter((o) => !mesma(o, i.conta, i.mes));
    if (!i.numero) { if (existia) apagados++; continue; }
    lista.push({ ano, mes: i.mes, empresa, conta: i.conta, centro, valor: i.numero });
    gravados++;
  }
  return { lancamentos: lista, gravados, apagados };
}

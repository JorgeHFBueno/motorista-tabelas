/* Limpeza da Contabilidade (2026-12-15; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Contabilidade"): 360-contabilidade (uma
 * linha por débito ou crédito) → erp-contabilidade/{número do lançamento} (o lançamento com as suas linhas) e erp-indices/contabil-{ano}
 * (o débito e o crédito de cada mês, empresa e conta, para o Balancete e a DRE Contábil sem ler os lançamentos). O lançamento é o número, a
 * empresa e a data: a numeração do Elevor é uma só para as empresas, mas ele repete o número no resgate automático de cada dia e nas duas
 * pontas da transferência entre empresas; o documento leva o código da primeira linha. Ficam como vieram os lançamentos de um lado só (nota
 * com débito e sem crédito, por exemplo); a linha sem D/C vai para o lado que fecha o lançamento. O saldo inicial do Elevor
 * (360-contabilidade-saldo-inicial) entra no índice do ano dele. Função pura: o limpar.ts lê, chama e grava.
 *
 * O Elevor gerava os lançamentos sozinho a partir das operações (notas, movimentos no banco e baixas a pagar e a receber); a origem
 * guarda os códigos do Elevor de cada uma, que são os mesmos do ERP (títulos e notas) ou ficam no `elevor` do movimento e do recibo.
 * Ficam fora: o usuário, o fechamento do mês (vazio em todas as linhas), o plano (só há o 1) e as origens que o Elevor nunca usou aqui
 * (produção, CT-e, cheques, vale-presente, agro), que só entram se vierem preenchidas. */
import type { Linha } from './bruto360';
import { consertarTexto } from './limpezaFinanceiro';

export type LinhaContabil = { conta: string; natureza: 'D' | 'C'; valor: number; centro: string };
export type OrigemContabil = { tipo: 'nota' | 'banco' | 'pagar' | 'receber' | 'outro'; titulo?: string; baixa?: string; movimento?: string; nota?: string; numeroNota?: string };
export type LancamentoContabil = {
  codigo: string; numero: string; empresa: string; data: string; historico: string; complemento: string; pessoa: string; origem: OrigemContabil;
  linhas: LinhaContabil[]; contas: string[]; valor: number;
};

const codigo = (v: unknown) => (['', '0', '-1', 'null', 'undefined'].includes(String(v ?? '').trim()) ? '' : String(v).trim());
const numero = (v: unknown) => Number(String(v ?? 0).replace(',', '.')) || 0;
const r2 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 100) / 100;
const TIPOS: Record<string, OrigemContabil['tipo']> = { NT: 'nota', BC: 'banco', CP: 'pagar', CR: 'receber' };
/** As colunas de origem que entram só quando vêm preenchidas (nunca no Elevor da Ledur até 03/2026). */
const OUTRAS_ORIGENS = ['CodProducoes', 'CodChequesMovimentacoes', 'CodConhecimentosTransporte', 'CodConhecimentosTransporteOS', 'CodProdutos',
  'CodValesPresenteCancelamento', 'CodProducoesSementes', 'CodProducoesSementesItensDescartes', 'CodAgroAtividades'];

/**
 * A data do lançamento de banco com o ano digitado errado no Elevor, pelo movimento (o código do Elevor): a mesma correção que a importação
 * do Financeiro fez pela data de criação do movimento (dataCorrigida em limpezaFinanceiro.ts), para os dois ficarem iguais. Os ajustes de
 * 31/12/2000 (movimentos 21639 e 21640) ficam como no Financeiro.
 */
export const DATAS_DOS_MOVIMENTOS: Record<string, string> = { 25217: '2026-02-02' };

/** Os lançamentos (número, empresa e data) e o índice de cada ano. */
export function contabilidadeDoElevor(linhas: Linha[], iniciais: Linha[], avisar: (a: string) => void): Record<string, Record<string, unknown>> {
  const grupos = new Map<string, Linha[]>();
  for (const l of linhas) {
    const n = codigo(l.NrLancamento);
    if (!n) { avisar(`Linha ${String(l.Cod)} sem número de lançamento; fica fora.`); continue; }
    const k = `${n}|${codigo(l.CodEmpresas)}|${DATAS_DOS_MOVIMENTOS[codigo(l.CodFinanceiroBancosCaixa)] ?? String(l.Data ?? '').slice(0, 10)}`;
    const g = grupos.get(k);
    if (g) g.push(l); else grupos.set(k, [l]);
  }
  const docs: Record<string, Record<string, unknown>> = {};
  const indices = new Map<number, { valores: Record<string, [number, number]>; lancamentos: number; iniciais: Record<string, number> }>();
  const indice = (ano: number) => {
    let i = indices.get(ano);
    if (!i) { i = { valores: {}, lancamentos: 0, iniciais: {} }; indices.set(ano, i); }
    return i;
  };
  let outras = 0, umLado = 0, semNatureza = 0, repetidos = 0;
  const vistos = new Set<string>();
  for (const [k, ls] of grupos) {
    ls.sort((a, b) => Number(a.Cod) - Number(b.Cod));
    const p = ls[0];
    const [n, empresa, data] = k.split('|');
    if (vistos.has(n)) repetidos++;
    vistos.add(n);
    const origem: OrigemContabil = { tipo: TIPOS[String(p.Tipo)] ?? 'outro' };
    const titulo = codigo(p.CodFinanceiroTitulos), baixa = codigo(p.CodFinanceiroTitulosPagamentos), movimento = codigo(p.CodFinanceiroBancosCaixa);
    const nota = codigo(p.CodNotas), numeroNota = codigo(p.NrNota);
    if (titulo) origem.titulo = titulo;
    if (baixa) origem.baixa = baixa;
    if (movimento) origem.movimento = movimento;
    if (nota) origem.nota = nota;
    if (numeroNota) origem.numeroNota = numeroNota;
    if (ls.some((l) => OUTRAS_ORIGENS.some((c) => codigo(l[c])))) { outras++; origem.tipo = 'outro'; }
    const lado = (natureza: string) => r2(ls.filter((l) => l.TipoLancamento === natureza).reduce((s, l) => s + numero(l.Valor), 0));
    const faltante: 'D' | 'C' = lado('C') > lado('D') ? 'D' : 'C';
    const linhasDoc: LinhaContabil[] = ls.map((l) => {
      if (l.TipoLancamento !== 'D' && l.TipoLancamento !== 'C') semNatureza++;
      return { conta: codigo(l.ContaNumero), natureza: l.TipoLancamento === 'D' || l.TipoLancamento === 'C' ? l.TipoLancamento : faltante, valor: r2(numero(l.Valor)), centro: codigo(l.CodCentrosCusto) };
    });
    const debito = r2(linhasDoc.filter((l) => l.natureza === 'D').reduce((s, l) => s + l.valor, 0));
    const credito = r2(linhasDoc.filter((l) => l.natureza === 'C').reduce((s, l) => s + l.valor, 0));
    if (debito !== credito) umLado++;
    const cod = codigo(p.Cod);
    docs[`erp-contabilidade/${cod}`] = {
      codigo: cod, numero: n, empresa, data, historico: codigo(p.CodHistoricos), complemento: consertarTexto(String(p.HistoricoComplementar ?? '')).trim().replace(/\s+/g, ' ').slice(0, 300),
      pessoa: codigo(p.CodClientes), origem, linhas: linhasDoc, contas: [...new Set(linhasDoc.map((l) => l.conta))], valor: Math.max(debito, credito),
    } satisfies LancamentoContabil;
    const idx = indice(Number(data.slice(0, 4)));
    idx.lancamentos++;
    for (const l of linhasDoc) {
      const k = `${data.slice(5, 7)}|${empresa}|${l.conta}`;
      const v = idx.valores[k] ?? [0, 0];
      if (l.natureza === 'D') v[0] = r2(v[0] + l.valor); else v[1] = r2(v[1] + l.valor);
      idx.valores[k] = v;
    }
  }
  for (const s of iniciais) {
    const ano = Number(s.Ano), conta = codigo(s.ContaNumero), empresa = codigo(s.CodEmpresas);
    if (!ano || !conta) continue;
    const k = `${empresa}|${conta}`;
    const i = indice(ano);
    i.iniciais[k] = r2((i.iniciais[k] ?? 0) + (s.Tipo === 'C' ? -1 : 1) * numero(s.Saldo));
  }
  if (repetidos) avisar(`${repetidos} lançamento(s) com o número de outro (outro dia ou outra empresa): cada um vira um documento.`);
  if (semNatureza) avisar(`${semNatureza} linha(s) sem D/C: vão para o lado que fecha o lançamento.`);
  if (umLado) avisar(`${umLado} lançamento(s) com débito diferente do crédito (de um lado só, no Elevor): ficam como vieram.`);
  if (outras) avisar(`${outras} lançamento(s) com origem fora de nota, banco e baixas (produção, cheque, CT-e...): a origem fica como "outro".`);
  for (const [ano, i] of indices) docs[`erp-indices/contabil-${ano}`] = { ano, valores: i.valores, lancamentos: i.lancamentos, iniciais: i.iniciais };
  return docs;
}

/** Confere o total de débitos e créditos por empresa e ano com a soma direta das linhas do Elevor, e o número de linhas. */
export function conferirContabilidade(linhas: Linha[], docs: Record<string, Record<string, unknown>>): string[] {
  const somar = (m: Map<string, number>, k: string, v: number) => m.set(k, r2((m.get(k) ?? 0) + v));
  const elevor = new Map<string, number>(), erp = new Map<string, number>();
  // A linha sem D/C conta só no total (o lado dela sai da conta do lançamento).
  for (const l of linhas) {
    if (!codigo(l.NrLancamento)) continue;
    const base = `${codigo(l.CodEmpresas)}|${(DATAS_DOS_MOVIMENTOS[codigo(l.CodFinanceiroBancosCaixa)] ?? String(l.Data)).slice(0, 4)}`;
    somar(elevor, `${base}|total`, numero(l.Valor));
    if (l.TipoLancamento === 'D' || l.TipoLancamento === 'C') somar(elevor, `${base}|${l.TipoLancamento}`, numero(l.Valor)); else somar(elevor, `${base}|sem`, numero(l.Valor));
  }
  let nLinhas = 0;
  for (const [caminho, d] of Object.entries(docs)) {
    if (!caminho.startsWith('erp-contabilidade/')) continue;
    for (const l of d.linhas as LinhaContabil[]) {
      nLinhas++;
      somar(erp, `${d.empresa}|${String(d.data).slice(0, 4)}|total`, l.valor);
      somar(erp, `${d.empresa}|${String(d.data).slice(0, 4)}|${l.natureza}`, l.valor);
    }
  }
  const r: string[] = [];
  for (const k of [...new Set([...elevor.keys(), ...erp.keys()])].sort()) {
    if (k.endsWith('|sem')) continue;
    const base = k.slice(0, k.lastIndexOf('|'));
    // D e C do ERP: os do Elevor mais as linhas sem D/C que foram para aquele lado (a diferença fica dentro delas).
    const a = elevor.get(k) ?? 0, b = erp.get(k) ?? 0;
    if (!k.endsWith('|total') && a !== b && Math.abs(b - a) <= (elevor.get(`${base}|sem`) ?? 0) + 0.005) {
      r.push(`igual empresa|ano|natureza ${k}: Elevor ${a.toFixed(2)} + linhas sem D/C, ERP ${b.toFixed(2)}`);
      continue;
    }
    r.push(`${a === b ? 'igual' : 'DIFERENÇA'} empresa|ano|natureza ${k}: Elevor ${a.toFixed(2)}, ERP ${b.toFixed(2)}`);
  }
  const comNumero = linhas.filter((l) => codigo(l.NrLancamento)).length;
  r.push(`${comNumero === nLinhas ? 'igual' : 'DIFERENÇA'} linhas: Elevor ${comNumero}, ERP ${nLinhas}`);
  return r;
}

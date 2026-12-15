// Contabilidade do ERP (2026-12-15): as contas puras, sem Firebase, para os testes. Os lançamentos vêm do Elevor (erp-contabilidade, um
// documento por lançamento com as linhas de débito e crédito) e o índice de cada ano (erp-indices/contabil-{ano}: o débito e o crédito
// de cada mês, empresa e conta, e o saldo inicial). O ERP ainda não gera lançamentos: isso se decide com o contador. A leitura fica em
// contabilidadeErp.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-contabilidade.md.
import type { LinhaRel, Valores } from '../estoques/relatoriosEstoque';
import type { ValoresConta } from '../financeiro/dreRegras';

type Item = Record<string, string>;
export type LinhaContabil = { conta: string; natureza: 'D' | 'C'; valor: number; centro: string };
export type OrigemContabil = { tipo: 'nota' | 'banco' | 'pagar' | 'receber' | 'outro'; titulo?: string; baixa?: string; movimento?: string; nota?: string; numeroNota?: string };
/** O lançamento: o número do Elevor, a empresa e a data (o Elevor repete o número em outro dia ou empresa); o código é o do documento. */
export type LancamentoContabil = {
  codigo: string; numero: string; empresa: string; data: string; historico: string; complemento: string; pessoa: string; origem: OrigemContabil;
  linhas: LinhaContabil[]; contas: string[]; valor: number;
};
/** O índice de um ano: "MM|empresa|conta" → [débito, crédito]; o saldo inicial "empresa|conta" → valor (devedor positivo). */
export type IndiceContabil = { ano: number; valores: Record<string, [number, number]>; iniciais?: Record<string, number> };

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const porClassificacao = (a: Item, b: Item) => a.conta.localeCompare(b.conta, 'pt-BR', { numeric: true });
const mesDe = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
/** O primeiro ano da contabilidade do Elevor (outubro de 2023). */
export const PRIMEIRO_ANO_CONTABIL = 2023;

export const ORIGENS_CONTABIL: Record<OrigemContabil['tipo'], string> = { nota: 'Nota', banco: 'Bancos/Caixa', pagar: 'Baixa a pagar', receber: 'Baixa a receber', outro: 'Outra' };
/** Conta de resultado (Tipo Conta 04): o saldo recomeça a cada ano. */
export const contaDeResultado = (p: Item | undefined) => p?.tipoConta === '04';
export const grauDe = (conta: string) => conta.split('.').length;

// ---------------- Consulta ----------------

export type FiltroLancamentos = { empresa: string; de: string; ate: string; numero: string; conta: string; origem: string; texto: string };
export const filtroLancamentos = (hoje: string): FiltroLancamentos => ({ empresa: '', de: `${hoje.slice(0, 7)}-01`, ate: hoje, numero: '', conta: '', origem: '', texto: '' });

/** Como buscar: pelo número; senão pela conta no período; senão pelo período (os 1.000 mais novos). */
export type BuscaLancamentos = { por: 'numero'; numero: string } | { por: 'periodo'; de: string; ate: string; conta: string };
export function buscaDosLancamentos(f: FiltroLancamentos): BuscaLancamentos | string {
  if (f.numero.trim()) return /^\d+$/.test(f.numero.trim()) ? { por: 'numero', numero: f.numero.trim() } : 'O número do lançamento tem só algarismos.';
  if (!f.de || !f.ate || f.de > f.ate) return 'Informe o período.';
  return { por: 'periodo', de: f.de, ate: f.ate, conta: f.conta };
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Os filtros que a busca não usou: empresa, origem e o texto do histórico; os mais novos primeiro. */
export function filtrarLancamentos(lista: LancamentoContabil[], f: FiltroLancamentos): LancamentoContabil[] {
  const t = semAcento(f.texto.trim());
  return lista.filter((l) => (!f.empresa || l.empresa === f.empresa) && (!f.origem || l.origem.tipo === f.origem) && (!t || semAcento(l.complemento).includes(t)))
    .sort((a, b) => b.data.localeCompare(a.data) || Number(b.numero) - Number(a.numero) || Number(b.codigo) - Number(a.codigo));
}

// ---------------- Saldos pelo índice ----------------

/** O que a conta movimentou (débito − crédito) e os débitos e créditos de uma empresa (ou todas), nos meses [de, ate] (AAAA-MM). */
function movimento(indices: IndiceContabil[], empresa: string, de: string, ate: string) {
  const r = new Map<string, { d: number; c: number }>();
  for (const i of indices) {
    for (const [k, [d, c]] of Object.entries(i.valores)) {
      const [mes, emp, conta] = k.split('|');
      const m = `${i.ano}-${mes}`;
      if ((empresa && emp !== empresa) || m < de || m > ate) continue;
      const x = r.get(conta) ?? { d: 0, c: 0 };
      x.d = r2(x.d + d);
      x.c = r2(x.c + c);
      r.set(conta, x);
    }
  }
  return r;
}

/** O saldo de cada conta (devedor positivo) antes do mês inicial: o saldo inicial e o movimento desde o começo; nas contas de resultado,
 *  só desde janeiro do ano. */
export function saldosAntes(indices: IndiceContabil[], planos: Item[], empresa: string, mesInicial: string): Map<string, number> {
  const ano = Number(mesInicial.slice(0, 4));
  const porCodigo = new Map(planos.map((p) => [p.codigo, p]));
  const anterior = (m: string) => { const n = mesDe(`${m}-01`) - 1; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`; };
  const r = new Map<string, number>();
  const somar = (conta: string, v: number) => r.set(conta, r2((r.get(conta) ?? 0) + v));
  for (const [conta, x] of movimento(indices, empresa, '0000-00', anterior(mesInicial))) {
    if (!contaDeResultado(porCodigo.get(conta))) somar(conta, x.d - x.c);
  }
  for (const [conta, x] of movimento(indices, empresa, `${ano}-01`, anterior(mesInicial))) {
    if (contaDeResultado(porCodigo.get(conta))) somar(conta, x.d - x.c);
  }
  for (const i of indices) {
    if (i.ano > ano) continue;
    for (const [k, v] of Object.entries(i.iniciais ?? {})) {
      const [emp, conta] = k.split('|');
      if ((!empresa || emp === empresa) && (!contaDeResultado(porCodigo.get(conta)) || i.ano === ano)) somar(conta, v);
    }
  }
  return r;
}

/**
 * Balancete: por conta, o saldo anterior, os débitos, os créditos e o saldo atual (devedor positivo, credor negativo), em meses inteiros.
 * A sintética soma as contas abaixo dela; o grau limita até onde o plano desce. A última linha é o total das analíticas (débitos = créditos).
 */
export function balancete(f: Valores, indices: IndiceContabil[], planos: Item[]): LinhaRel[] {
  const de = (f.de || '2026-01-01').slice(0, 7), ate = (f.ate || f.de || '2026-01-01').slice(0, 7);
  const antes = saldosAntes(indices, planos, f.empresa ?? '', de);
  const mov = movimento(indices, f.empresa ?? '', de, ate);
  const grau = Number(f.grau) || 9;
  const daConta = (p: Item) => {
    const abaixo = planos.filter((x) => x.analitica === '1' && (x.conta === p.conta || x.conta.startsWith(`${p.conta}.`)));
    let anterior = 0, d = 0, c = 0;
    for (const x of abaixo) { anterior += antes.get(x.codigo) ?? 0; d += mov.get(x.codigo)?.d ?? 0; c += mov.get(x.codigo)?.c ?? 0; }
    return { anterior: r2(anterior), debito: r2(d), credito: r2(c), atual: r2(anterior + d - c) };
  };
  const linhas: LinhaRel[] = [];
  for (const p of [...planos].sort(porClassificacao)) {
    if (grauDe(p.conta) > grau) continue;
    const v = daConta(p);
    if (f.zeradas !== 'true' && !v.anterior && !v.debito && !v.credito && !v.atual) continue;
    linhas.push({ conta: p.conta, descricao: p.descricao, ...v, ...(p.analitica === '1' ? {} : { _destaque: 1 }) });
  }
  const analiticas = planos.filter((p) => p.analitica === '1').map(daConta);
  const soma = (k: 'anterior' | 'debito' | 'credito' | 'atual') => r2(analiticas.reduce((s, x) => s + x[k], 0));
  linhas.push({ conta: '', descricao: 'Total (contas analíticas)', anterior: soma('anterior'), debito: soma('debito'), credito: soma('credito'), atual: soma('atual'), _destaque: 1 });
  return linhas;
}

/** Os valores por conta e mês para a DRE Contábil: crédito − débito (a receita soma, a despesa tira), como o realizado do Financeiro. */
export function valoresContabeis(indices: IndiceContabil[], empresa: string): ValoresConta {
  const r: ValoresConta = new Map();
  for (const i of indices) {
    for (const [k, [d, c]] of Object.entries(i.valores)) {
      const [mes, emp, conta] = k.split('|');
      if (empresa && emp !== empresa) continue;
      const m = r.get(conta) ?? new Map<string, number>();
      m.set(`${i.ano}-${mes}`, r2((m.get(`${i.ano}-${mes}`) ?? 0) + c - d));
      r.set(conta, m);
    }
  }
  return r;
}

/**
 * Razão de uma conta: o saldo anterior, cada lançamento do período com a contrapartida, o débito, o crédito e o saldo depois dele, e o
 * total. O período vale em dias; o saldo anterior soma os meses inteiros antes dele (índice) e os dias do mês inicial antes da data.
 */
export function razao(f: Valores, conta: Item, lancamentos: LancamentoContabil[], antesDoMes: number, planos: Item[]): LinhaRel[] {
  const porCodigo = new Map(planos.map((p) => [p.codigo, p]));
  const daPessoa = (l: LancamentoContabil) => !f.pessoa || l.pessoa === f.pessoa;
  const doPeriodo = lancamentos.filter((l) => (!f.empresa || l.empresa === f.empresa) && daPessoa(l)).sort((a, b) => a.data.localeCompare(b.data) || Number(a.numero) - Number(b.numero));
  const valorNa = (l: LancamentoContabil) => {
    let d = 0, c = 0;
    for (const x of l.linhas) if (x.conta === conta.codigo) { if (x.natureza === 'D') d += x.valor; else c += x.valor; }
    return { d: r2(d), c: r2(c) };
  };
  // Os dias do mês inicial antes da data: o índice só tem o mês inteiro.
  let saldo = antesDoMes;
  for (const l of doPeriodo) if (l.data < f.de) { const v = valorNa(l); saldo = r2(saldo + v.d - v.c); }
  const linhas: LinhaRel[] = [{ data: null, numero: '', historico: 'Saldo anterior', contrapartida: '', debito: null, credito: null, saldo, _destaque: 1 }];
  let td = 0, tc = 0;
  for (const l of doPeriodo) {
    if (l.data < f.de || l.data > f.ate) continue;
    const v = valorNa(l);
    if (!v.d && !v.c) continue;
    saldo = r2(saldo + v.d - v.c);
    td = r2(td + v.d);
    tc = r2(tc + v.c);
    const outras = [...new Set(l.linhas.filter((x) => x.conta !== conta.codigo).map((x) => x.conta))];
    const contra = outras.length === 1 ? porCodigo.get(outras[0]) : undefined;
    linhas.push({
      data: l.data, numero: l.numero, historico: l.complemento, contrapartida: outras.length > 1 ? 'Diversas' : contra ? `${contra.conta} - ${contra.descricao}` : outras[0] ?? '',
      debito: v.d || null, credito: v.c || null, saldo,
    });
  }
  linhas.push({ data: null, numero: '', historico: 'Total do período', contrapartida: '', debito: td, credito: tc, saldo, _destaque: 1 });
  return linhas;
}


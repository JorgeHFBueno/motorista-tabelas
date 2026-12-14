// Extrato do banco e conciliação do ERP com dados reais (Módulo 2 — Financeiro, parte 4, 2026-12-11): as regras puras de
// /erp/financeiro/conciliacao, sem Firebase, para os testes. As linhas do OFX vivem em erp-extratos (gravadas pela Function
// erpExtratoImportar) e as conciliações em erp-conciliacoes; cada lado guarda o código da sua conciliação no campo `conciliacao`.
// A grade põe banco e sistema lado a lado, dia a dia, com as sugestões (mesmo valor, até 3 dias; no recibo, uma linha por título) e o saldo do dia. The
// Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md ("Projeto do banco do Financeiro") e 01_FIRESTORE/COLECOES/erp-financeiro.md.
import { comSinal, type MovimentoErp } from './bancosRegras';

export type LinhaExtratoErp = {
  codigo: string; conta: string; data: string; valor: number; historico: string; documento: string; fitid: string; conciliacao: string | null; ignorado: boolean;
};

export type LinhaGrade = {
  tipo: 'conc' | 'sug' | 'regra' | 'ex' | 'ig' | 'mv' | 'saldo'; /** A regra que lança a linha do banco. */ regra?: RegraConciliacao;
  ex?: LinhaExtratoErp | null; mv?: MovimentoErp | null; /** As linhas do banco da sugestão (na linha do lançamento). */ grupo?: string[]; cid?: string; dia?: string; saldoEx?: number; saldoMv?: number;
};
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const maisDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const diasEntre = (a: string, b: string) => Math.abs(Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000));

/** Uma sugestão: o lançamento e as linhas do banco dele (uma, ou uma por título do recibo). */
export type Sugestao = { mv: MovimentoErp; extratos: LinhaExtratoErp[] };

/**
 * O que casa entre o que está sem conciliação, na mesma conta e com até 3 dias de diferença, o mais perto primeiro:
 * 1. o recibo de vários títulos com uma linha do banco para cada título (o banco paga boleto a boleto; o lançamento guarda o valor de
 *    cada baixa). Só sugere se achar todas as linhas;
 * 2. o lançamento com uma linha do mesmo valor (também o recibo de vários títulos que o banco mostra num valor só).
 */
export function sugestoes(extrato: LinhaExtratoErp[], movs: MovimentoErp[]): Sugestao[] {
  const livres = extrato.filter((e) => !e.conciliacao && !e.ignorado);
  const abertos = movs.filter((m) => !m.conciliacao);
  const usadas = new Set<string>();
  const feitos = new Set<string>();
  const r: Sugestao[] = [];
  /** A linha livre mais perto do dia do lançamento com esse valor (com sinal). */
  const linhaDe = (m: MovimentoErp, valor: number, fora: Set<string>) => livres
    .filter((x) => !usadas.has(x.codigo) && !fora.has(x.codigo) && x.conta === m.conta && Math.abs(x.valor - valor) < 0.005 && diasEntre(m.data, x.data) <= 3)
    .sort((a, b) => diasEntre(a.data, m.data) - diasEntre(b.data, m.data))[0];
  const aceitar = (mv: MovimentoErp, linhas: LinhaExtratoErp[]) => { linhas.forEach((x) => usadas.add(x.codigo)); feitos.add(mv.codigo); r.push({ mv, extratos: linhas }); };
  for (const m of abertos) {
    const valores = (m.baixas ?? []).map((b) => b.valor).filter((v) => v > 0);
    if (valores.length < 2) continue;
    const linhas: LinhaExtratoErp[] = [];
    for (const v of valores) {
      const x = linhaDe(m, m.natureza === 'E' ? v : -v, new Set(linhas.map((l) => l.codigo)));
      if (!x) break;
      linhas.push(x);
    }
    if (linhas.length === valores.length && Math.abs(r2(linhas.reduce((s, x) => s + x.valor, 0)) - comSinal(m)) < 0.005) aceitar(m, linhas);
  }
  for (const x of livres) {
    if (usadas.has(x.codigo)) continue;
    const m = abertos.filter((c) => !feitos.has(c.codigo) && c.conta === x.conta && Math.abs(comSinal(c) - x.valor) < 0.005 && diasEntre(c.data, x.data) <= 3)
      .sort((a, b) => diasEntre(a.data, x.data) - diasEntre(b.data, x.data))[0];
    if (m) aceitar(m, [x]);
  }
  return r;
}

// ---------------- regras de lançamento automático (2026-12-14)

/** Uma regra de erp-catalogos/regras-conciliacao (ou -ignorar, sem plano, centro, histórico e valePara). */
export type RegraConciliacao = Record<string, string>;
export type RegrasConciliacao = { lancar: RegraConciliacao[]; ignorar: RegraConciliacao[] };
const comparavel = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

/**
 * A linha do extrato casa com a regra quando atende a tudo o que está preenchido: o texto contido no histórico, o documento igual, a
 * conta, entrada ou saída, a faixa do valor (sem sinal) e a do dia. Regra inativa, ou sem texto e sem documento, não casa com nada.
 */
export function casaComRegra(x: LinhaExtratoErp, r: RegraConciliacao): boolean {
  const valor = Math.abs(x.valor);
  return r.ativo === '1' && Boolean(r.texto || r.documento)
    && (!r.texto || comparavel(x.historico).includes(comparavel(r.texto))) && (!r.documento || comparavel(x.documento) === comparavel(r.documento))
    && (!r.conta || r.conta === x.conta) && (r.valePara !== 'E' || x.valor > 0) && (r.valePara !== 'S' || x.valor < 0)
    && (!r.valorDe || valor >= Number(r.valorDe) - 0.005) && (!r.valorAte || valor <= Number(r.valorAte) + 0.005)
    && (!r.dataDe || x.data >= r.dataDe) && (!r.dataAte || x.data <= r.dataAte);
}
/** A regra que lança a linha: a de menor código entre as que casam; nenhuma se a linha está nas que se ignoram. */
export function regraDaLinha(x: LinhaExtratoErp, regras: RegrasConciliacao): RegraConciliacao | null {
  if (regras.ignorar.some((r) => casaComRegra(x, r))) return null;
  return regras.lancar.filter((r) => casaComRegra(x, r)).sort((a, b) => Number(a.codigo) - Number(b.codigo))[0] ?? null;
}
/** O lançamento que a regra propõe para a linha (o que a Function erpConciliarLancando recebe). */
export const lancamentoDaRegra = (x: LinhaExtratoErp, r: RegraConciliacao) =>
  ({ plano: r.plano, centro: r.centro ?? '', subcentro: '', historico: (r.historico || x.historico).slice(0, 200) });

/**
 * A grade da Conciliação Detalhada: banco e sistema lado a lado, dia a dia. O conciliado aparece agrupado (as linhas e os lançamentos
 * da mesma conciliação juntos, no dia da primeira); depois a sugestão, a linha que uma regra lança, a só do banco, a ignorada e o
 * lançamento só do sistema;
 * no fim de cada dia, o "Saldo do Dia" de cada lado, partindo do saldo anterior do sistema (o OFX não traz o saldo de cada dia).
 */
export function montarGrade(
  de: string, ate: string, hoje: string, extrato: LinhaExtratoErp[], movs: MovimentoErp[], saldoAnterior: number, regras: RegrasConciliacao = { lancar: [], ignorar: [] },
): LinhaGrade[] {
  const ex = extrato.filter((x) => x.data >= de && x.data <= ate);
  const mv = movs.filter((m) => m.data >= de && m.data <= ate && !m.saldoInicial);
  const sugeridas = sugestoes(ex, mv);
  const comPar = new Set(sugeridas.map((s) => s.mv.codigo));
  const daLinha = new Map(sugeridas.flatMap((s) => s.extratos.map((x) => [x.codigo, s] as const)));
  const feitos = new Set<string>();
  const out: LinhaGrade[] = [];
  const grupo = (cid: string) => {
    if (feitos.has(cid)) return;
    feitos.add(cid);
    const lx = ex.filter((x) => x.conciliacao === cid), lm = mv.filter((m) => m.conciliacao === cid);
    for (let k = 0; k < Math.max(lx.length, lm.length); k++) out.push({ tipo: 'conc', ex: lx[k] ?? null, mv: lm[k] ?? null, cid });
  };
  // A sugestão aparece inteira no dia da primeira linha dela, com o lançamento ao lado da primeira.
  const sugestao = (s: Sugestao) => {
    if (feitos.has(`s${s.mv.codigo}`)) return;
    feitos.add(`s${s.mv.codigo}`);
    s.extratos.forEach((x, k) => out.push(k ? { tipo: 'sug', ex: x, mv: null } : { tipo: 'sug', ex: x, mv: s.mv, grupo: s.extratos.map((l) => l.codigo) }));
  };
  const fim = ate < hoje ? ate : hoje;
  let saldoEx = saldoAnterior, saldoMv = saldoAnterior;
  for (let dia = de; dia <= fim; dia = maisDias(dia, 1)) {
    const doDiaEx = ex.filter((x) => x.data === dia), doDiaMv = mv.filter((m) => m.data === dia);
    for (const x of doDiaEx) {
      if (x.conciliacao) grupo(x.conciliacao);
      else if (x.ignorado) out.push({ tipo: 'ig', ex: x });
      else if (daLinha.has(x.codigo)) sugestao(daLinha.get(x.codigo)!);
      else {
        const regra = regraDaLinha(x, regras);
        out.push(regra ? { tipo: 'regra', ex: x, regra } : { tipo: 'ex', ex: x });
      }
    }
    for (const m of doDiaMv) {
      if (m.conciliacao) grupo(m.conciliacao);
      else if (!comPar.has(m.codigo)) out.push({ tipo: 'mv', mv: m });
    }
    if (!doDiaEx.length && !doDiaMv.length) continue;
    saldoEx = r2(saldoEx + doDiaEx.filter((x) => !x.ignorado).reduce((s, x) => s + x.valor, 0));
    saldoMv = r2(saldoMv + doDiaMv.reduce((s, m) => s + comSinal(m), 0));
    out.push({ tipo: 'saldo', dia, saldoEx, saldoMv });
  }
  return out;
}

/** Conciliação Resumida: em cada dia da conta, ✓ (tudo conciliado ou ignorado), ✗ (ficou pendência) ou nada (sem movimento). */
export function situacaoDoDia(conta: string, dia: string, extrato: LinhaExtratoErp[], movs: MovimentoErp[]): 'ok' | 'pendente' | null {
  const ex = extrato.filter((x) => x.conta === conta && x.data === dia);
  const mv = movs.filter((m) => m.conta === conta && m.data === dia && !m.saldoInicial);
  if (!ex.length && !mv.length) return null;
  return ex.every((x) => x.conciliacao || x.ignorado) && mv.every((m) => m.conciliacao) ? 'ok' : 'pendente';
}

/** As transações do OFX para a Function: o que ela confere (data, valor, FITID, documento, histórico), sem o resto do arquivo. */
export const paraImportar = (transacoes: ReturnType<typeof lerOfx>) =>
  transacoes.map((t) => ({ data: t.data, valor: Math.round(t.valor * 100) / 100, fitid: t.fitid, documento: t.documento.slice(0, 40), historico: t.historico.slice(0, 200) }));

// ---------------- OFX ----------------

/** Lê as transações do OFX do banco (SGML ou XML): data, valor, FITID, número e histórico. O arquivo não sai do navegador. */
export function lerOfx(texto: string): Array<{ data: string; valor: number; fitid: string; documento: string; historico: string }> {
  const blocos = texto.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0]);
  if (!blocos.length) throw new Error('O arquivo não é um extrato OFX (não achei <STMTTRN>).');
  const campo = (b: string, nome: string) => (b.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i'))?.[1] ?? '').trim();
  return blocos.map((b) => {
    const d = campo(b, 'DTPOSTED');
    const valor = Number(campo(b, 'TRNAMT').replace(',', '.'));
    if (!/^\d{8}/.test(d) || !Number.isFinite(valor)) throw new Error('Transação do OFX sem data ou valor.');
    return {
      data: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, valor, fitid: campo(b, 'FITID'),
      documento: campo(b, 'CHECKNUM') || campo(b, 'REFNUM'), historico: (campo(b, 'MEMO') || campo(b, 'NAME')).toUpperCase(),
    };
  });
}

/** O OFX vem em Windows-1252 nos bancos antigos e em UTF-8 nos novos: decide pelo cabeçalho do próprio arquivo. */
export async function lerArquivoOfx(arquivo: File) {
  const buf = await arquivo.arrayBuffer();
  const cabecalho = new TextDecoder('ascii').decode(buf.slice(0, 400));
  const codificacao = /CHARSET:\s*1252|ENCODING="?USASCII|windows-1252|ISO-8859-1/i.test(cabecalho) ? 'windows-1252' : 'utf-8';
  return new TextDecoder(codificacao).decode(buf);
}

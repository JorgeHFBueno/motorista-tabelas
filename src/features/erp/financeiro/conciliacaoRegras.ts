// Extrato do banco e conciliação do ERP com dados reais (Módulo 2 — Financeiro, parte 4, 2026-12-11): as regras puras de
// /erp/financeiro/conciliacao, sem Firebase, para os testes. As linhas do OFX vivem em erp-extratos (gravadas pela Function
// erpExtratoImportar) e as conciliações em erp-conciliacoes; cada lado guarda o código da sua conciliação no campo `conciliacao`.
// A grade põe banco e sistema lado a lado, dia a dia, com as sugestões de par (mesmo valor, até 3 dias) e o saldo do dia. The
// Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md ("Projeto do banco do Financeiro") e 01_FIRESTORE/COLECOES/erp-financeiro.md.
import { comSinal, type MovimentoErp } from './bancosRegras';

export type LinhaExtratoErp = {
  codigo: string; conta: string; data: string; valor: number; historico: string; documento: string; fitid: string; conciliacao: string | null; ignorado: boolean;
};

export type LinhaGrade = {
  tipo: 'conc' | 'sug' | 'ex' | 'ig' | 'mv' | 'saldo';
  ex?: LinhaExtratoErp | null; mv?: MovimentoErp | null; cid?: string; dia?: string; saldoEx?: number; saldoMv?: number;
};
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const maisDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const diasEntre = (a: string, b: string) => Math.abs(Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000));

/** Pares sugeridos entre o que está sem conciliação: mesmo valor (com sinal), mesma conta, até 3 dias de diferença, o mais perto. */
export function sugestoes(extrato: LinhaExtratoErp[], movs: MovimentoErp[]): Map<string, MovimentoErp> {
  const usados = new Set<string>();
  const pares = new Map<string, MovimentoErp>();
  for (const x of extrato.filter((e) => !e.conciliacao && !e.ignorado)) {
    const candidatos = movs.filter((m) => !m.conciliacao && !usados.has(m.codigo) && m.conta === x.conta && Math.abs(comSinal(m) - x.valor) < 0.005 && diasEntre(m.data, x.data) <= 3);
    const m = candidatos.sort((a, b) => diasEntre(a.data, x.data) - diasEntre(b.data, x.data))[0];
    if (m) { pares.set(x.codigo, m); usados.add(m.codigo); }
  }
  return pares;
}

/**
 * A grade da Conciliação Detalhada: banco e sistema lado a lado, dia a dia. O conciliado aparece agrupado (as linhas e os lançamentos
 * da mesma conciliação juntos, no dia da primeira); depois a sugestão, a linha só do banco, a ignorada e o lançamento só do sistema;
 * no fim de cada dia, o "Saldo do Dia" de cada lado, partindo do saldo anterior do sistema (o OFX não traz o saldo de cada dia).
 */
export function montarGrade(de: string, ate: string, hoje: string, extrato: LinhaExtratoErp[], movs: MovimentoErp[], saldoAnterior: number): LinhaGrade[] {
  const ex = extrato.filter((x) => x.data >= de && x.data <= ate);
  const mv = movs.filter((m) => m.data >= de && m.data <= ate && !m.saldoInicial);
  const pares = sugestoes(ex, mv);
  const comPar = new Set([...pares.values()].map((m) => m.codigo));
  const feitos = new Set<string>();
  const out: LinhaGrade[] = [];
  const grupo = (cid: string) => {
    if (feitos.has(cid)) return;
    feitos.add(cid);
    const lx = ex.filter((x) => x.conciliacao === cid), lm = mv.filter((m) => m.conciliacao === cid);
    for (let k = 0; k < Math.max(lx.length, lm.length); k++) out.push({ tipo: 'conc', ex: lx[k] ?? null, mv: lm[k] ?? null, cid });
  };
  const fim = ate < hoje ? ate : hoje;
  let saldoEx = saldoAnterior, saldoMv = saldoAnterior;
  for (let dia = de; dia <= fim; dia = maisDias(dia, 1)) {
    const doDiaEx = ex.filter((x) => x.data === dia), doDiaMv = mv.filter((m) => m.data === dia);
    for (const x of doDiaEx) {
      if (x.conciliacao) grupo(x.conciliacao);
      else if (x.ignorado) out.push({ tipo: 'ig', ex: x });
      else if (pares.has(x.codigo)) out.push({ tipo: 'sug', ex: x, mv: pares.get(x.codigo) });
      else out.push({ tipo: 'ex', ex: x });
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

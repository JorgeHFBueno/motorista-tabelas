// Escritório › DDA, as decisões sobre as pendências (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/escritorio-dda.md). Regras da
// tela sem React nem Firebase. Uma decisão por boleto (escritorio-dda-decisoes/{id do boleto}) e uma regra por fornecedor
// (escritorio-dda-regras/{CNPJ}). Decidir não lança nem paga: diz o que fazer e quem faz.
import type { LinhaDda } from './ddaDominio';

export type PessoaRef = { uid: string; nome: string };
export type Decisao = 'lancar' | 'aguardar_carga' | 'fornecedor' | 'indevida';
export const DECISOES: Record<Decisao, string> = {
  lancar: 'Lançar no ERP', aguardar_carga: 'Aguardar a carga', fornecedor: 'Falar com o fornecedor', indevida: 'Cobrança indevida',
};

export type DecisaoDda = { decisao: Decisao | ''; responsavel: PessoaRef | null; observacao: string; por: string; em: Date | null };
export type RegraFornecedor = { documento: string; nome: string; indevida: boolean; observacao: string; por: string };
export type Decisoes = { porBoleto: ReadonlyMap<string, DecisaoDda>; regras: ReadonlyMap<string, RegraFornecedor> };
export const SEM_DECISOES: Decisoes = { porBoleto: new Map(), regras: new Map() };

export type FormDecisao = { decisao: Decisao | ''; responsavel: PessoaRef | null; observacao: string };
export type FormRegra = { indevida: boolean; observacao: string };
export const MAXIMO_OBSERVACAO = 500;

const ehCnpj = (doc: string) => /^[0-9A-Z]{14}$/.test(doc);
/** Pessoa física ("CPF oculto") não tem regra: não dá para saber de quem é o próximo boleto. */
export const aceitaRegra = (b: LinhaDda) => ehCnpj(b.fornecedor.documento);

const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const pessoa = (v: unknown): PessoaRef | null => {
  const p = v as Partial<PessoaRef> | null;
  return p && typeof p.uid === 'string' && typeof p.nome === 'string' ? { uid: p.uid, nome: p.nome } : null;
};

export function decisaoDoDocumento(d: Record<string, unknown>): DecisaoDda {
  const em = d.atualizadoEm as { toDate?: () => Date } | null | undefined;
  return {
    decisao: texto(d.decisao) in DECISOES ? d.decisao as Decisao : '', responsavel: pessoa(d.responsavel), observacao: texto(d.observacao),
    por: pessoa(d.atualizadoPor)?.nome ?? '', em: em?.toDate?.() ?? null,
  };
}

export const regraDoDocumento = (id: string, d: Record<string, unknown>): RegraFornecedor => ({
  documento: id, nome: texto(d.nome), indevida: d.indevida === true, observacao: texto(d.observacao), por: pessoa(d.atualizadoPor)?.nome ?? '',
});

export type Pendencia = { decisao: Decisao | ''; porRegra: boolean; registro: DecisaoDda | null; regra: RegraFornecedor | null };

/** O que vale para o boleto: a decisão dele; sem ela, a regra do fornecedor ("cobrança indevida"). */
export function pendenciaDo(b: LinhaDda, { porBoleto, regras }: Decisoes): Pendencia {
  const registro = porBoleto.get(b.id) ?? null;
  const regra = regras.get(b.fornecedor.documento) ?? null;
  if (registro?.decisao) return { decisao: registro.decisao, porRegra: false, registro, regra };
  return { decisao: regra?.indevida ? 'indevida' : '', porRegra: regra?.indevida === true, registro, regra };
}

export type FiltroDecisao = 'todas' | 'sem' | 'minhas' | Decisao;

export function filtrarPorDecisao(xs: readonly LinhaDda[], decisoes: Decisoes, filtro: FiltroDecisao, uid: string): LinhaDda[] {
  return xs.filter((b) => {
    const p = pendenciaDo(b, decisoes);
    if (filtro === 'todas') return true;
    if (filtro === 'sem') return !p.decisao;
    if (filtro === 'minhas') return p.registro?.responsavel?.uid === uid;
    return p.decisao === filtro;
  });
}

/** Os boletos com pendência no ERP (os certos e os sem conferência ficam de fora) contados por decisão. */
export function contarDecisoes(xs: readonly LinhaDda[], decisoes: Decisoes, uid: string): Record<FiltroDecisao, number> {
  const pendentes = xs.filter((b) => b.erp && b.erp.situacao !== 'certo');
  const n = (f: FiltroDecisao) => filtrarPorDecisao(pendentes, decisoes, f, uid).length;
  return { todas: n('todas'), sem: n('sem'), minhas: n('minhas'), lancar: n('lancar'), aguardar_carga: n('aguardar_carga'), fornecedor: n('fornecedor'), indevida: n('indevida') };
}

export const formDaDecisao = (p: Pendencia): FormDecisao => ({ decisao: p.registro?.decisao ?? '', responsavel: p.registro?.responsavel ?? null, observacao: p.registro?.observacao ?? '' });
export const formDaRegra = (p: Pendencia): FormRegra => ({ indevida: p.regra?.indevida ?? false, observacao: p.regra?.observacao ?? '' });

/** O retrato do boleto na hora da decisão: fica com ela depois que o boleto sai do DDA. */
export const camposDoBoleto = (b: LinhaDda) => ({
  boleto: b.id, empresa: b.empresa, fornecedor: b.fornecedor.nome, documento: b.fornecedor.documento, valor: b.valor, vencimento: b.vencimento, numero: b.numero,
});
export const camposDaDecisao = (f: FormDecisao) => ({ decisao: f.decisao, responsavel: f.responsavel ? { uid: f.responsavel.uid, nome: f.responsavel.nome } : null, observacao: f.observacao.trim().slice(0, MAXIMO_OBSERVACAO) });
export const camposDaRegra = (f: FormRegra) => ({ indevida: f.indevida, observacao: f.observacao.trim().slice(0, MAXIMO_OBSERVACAO) });
export const regraVazia = (f: FormRegra) => !f.indevida && !f.observacao.trim();

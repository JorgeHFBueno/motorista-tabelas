// Projeções do Fluxo de Caixa com dados reais (2026-12-15): as regras puras da consulta /erp/financeiro/projecoes, sem Firebase, para os
// testes. A projeção é um item de erp-catalogos/projecoes (grava a Function erpCatalogoGravar); "Gerar Títulos" cria o título pela
// erpTituloGravar e "Gerar Bancos/Caixa" lança no banco pela erpMovimentoGravar, e as duas gravam na projeção o código do que geraram
// (titulo ou movimento): daí ela é efetivada e sai das pendentes. The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md.
import { lerValor } from './titulosRegras';

export type Projecao = {
  codigo: string; tipo: 'P' | 'R'; empresa: string; pessoa: string; numero: string; sequencia: string; vencimento: string; valor: string; plano: string;
  centro: string; historico: string; titulo: string; movimento: string;
};
export const efetivada = (p: Pick<Projecao, 'titulo' | 'movimento'>) => Boolean(p.titulo || p.movimento);

export type FiltroProjecoes = {
  empresa: string; de: string; ate: string; efetivada: 'nao' | 'sim'; tipo: '' | 'P' | 'R'; pessoa: string; plano: string; centro: string; valorDe: string; valorAte: string;
};
export const FILTRO_PROJECOES: FiltroProjecoes = { empresa: '', de: '', ate: '', efetivada: 'nao', tipo: '', pessoa: '', plano: '', centro: '', valorDe: '', valorAte: '' };

/** As projeções da consulta (FN_Projecoes), pela data e pelo código. */
export function filtrarProjecoes(itens: Projecao[], f: FiltroProjecoes): Projecao[] {
  const de = f.valorDe.trim() ? lerValor(f.valorDe) : NaN, ate = f.valorAte.trim() ? lerValor(f.valorAte) : NaN;
  return itens.filter((x) => (f.efetivada === 'sim') === efetivada(x) && (!f.empresa || x.empresa === f.empresa) && (!f.de || x.vencimento >= f.de)
    && (!f.ate || x.vencimento <= f.ate) && (!f.tipo || x.tipo === f.tipo) && (!f.pessoa || x.pessoa === f.pessoa) && (!f.plano || x.plano === f.plano)
    && (!f.centro || x.centro === f.centro) && (Number.isNaN(de) || Number(x.valor) >= de) && (Number.isNaN(ate) || Number(x.valor) <= ate))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || Number(a.codigo) - Number(b.codigo));
}

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

/** O título a gravar (erpTituloGravar) a partir da projeção: o número dela (ou PRJ e o código), o vencimento, o valor, o plano e o centro;
 * a emissão é hoje, ou o vencimento quando a projeção já venceu (o título não vence antes de ser emitido). */
export function tituloDaProjecao(p: Projecao, escolha: { tipoDocumento: string; situacao: string }, hoje: string): Record<string, unknown> | string {
  const rotulo = `A projeção ${p.codigo}`;
  if (efetivada(p)) return `${rotulo} já foi efetivada.`;
  if (!p.pessoa) return `${rotulo} não tem cliente/fornecedor: informe na ficha dela.`;
  if (!escolha.tipoDocumento) return 'Escolha o tipo de documento.';
  if (!escolha.situacao) return 'Escolha a situação.';
  const valor = r2(Number(p.valor));
  return {
    tipo: p.tipo, empresa: p.empresa, pessoa: p.pessoa, numero: (p.numero || `PRJ ${p.codigo}`).slice(0, 20), tipoDocumento: escolha.tipoDocumento, situacao: escolha.situacao,
    emissao: p.vencimento < hoje ? p.vencimento : hoje, vencimento: p.vencimento, programacao: '', valor, historico: p.historico, linhaDigitavel: '', banco: '', meio: '',
    condicao: '', descontoPontualidade: 0, multa: 0, juros: 0, competencia: '', referencia: { tipo: '', numero: '' },
    rateio: [{ plano: p.plano, centro: p.centro, subcentro: '', valor }],
  };
}

/** O lançamento no banco (erpMovimentoGravar) a partir da projeção, na data dela; a receber entra, a pagar sai. */
export function movimentoDaProjecao(p: Projecao, conta: string, hoje: string): Record<string, unknown> | string {
  const rotulo = `A projeção ${p.codigo}`;
  if (efetivada(p)) return `${rotulo} já foi efetivada.`;
  if (!conta) return 'Escolha a conta (banco ou caixa).';
  if (p.vencimento > hoje) return `${rotulo} vence em ${p.vencimento.split('-').reverse().join('/')}: o lançamento no banco não pode ter data futura.`;
  return {
    tipo: 'lancamento', conta, data: p.vencimento, natureza: p.tipo === 'R' ? 'E' : 'S', valor: r2(Number(p.valor)), historico: p.historico,
    documento: p.numero.slice(0, 30), plano: p.plano, centro: p.centro, subcentro: '',
  };
}

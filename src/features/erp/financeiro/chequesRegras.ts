// Cheques e adiantamentos do ERP com dados reais (Módulo 2 — Financeiro, parte 5, 2026-12-11): as regras puras de /erp/cheques,
// /erp/cheques/:id, /erp/cheques/status e /erp/adiantamentos, sem Firebase, para os testes. O cheque vive em erp-cheques e é gravado
// pelas Functions erpChequeGravar, erpChequeStatus e erpChequeExcluir; os status são os 3 do Elevor, fixos. O adiantamento é um
// título com a situação de tipo 99 (CRÉDITO/ADIANTAMENTO), como no Elevor e no ERP do Samuel: lança-se e cancela-se pelo Lançamento
// de Títulos e usa-se pela baixa. The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md e 01_FIRESTORE/COLECOES/erp-financeiro.md.
import { lerValor, valorCampo, type TituloErp } from './titulosRegras';

export type StatusCheque = 'aberto' | 'compensado' | 'devolvido';
/** Os 3 status do Elevor (CD_ChequesStatus), fixos: o que cada um faz no banco e na liquidação do cheque. */
export const STATUS_CHEQUES: Array<{ id: StatusCheque; descricao: string; movimentacao: string; liquidacao: string; padrao: boolean }> = [
  { id: 'aberto', descricao: 'Aberto', movimentacao: 'Não Realiza Movimentação', liquidacao: 'Não Realiza Liquidação', padrao: true },
  { id: 'compensado', descricao: 'Compensado', movimentacao: 'Realiza Movimentação (lança o valor na conta)', liquidacao: 'Realiza Liquidação', padrao: false },
  { id: 'devolvido', descricao: 'Devolvido', movimentacao: 'Desfaz Movimentação (lança o estorno, se estava compensado)', liquidacao: 'Desfaz Liquidação', padrao: false },
];
export const nomeStatus = (s: string) => STATUS_CHEQUES.find((x) => x.id === s)?.descricao ?? s;
/** As trocas de status permitidas (as mesmas da Function). */
export const TROCAS: Record<StatusCheque, StatusCheque[]> = { aberto: ['compensado', 'devolvido'], compensado: ['devolvido'], devolvido: ['aberto', 'compensado'] };

export type ChequeErp = {
  codigo: string; tipo: 'E' | 'R'; empresa: string; pessoa: string; nomePessoa: string; numero: string; banco: string; titular: string; documentoTitular: string;
  valor: number; data: string; vencimento: string; observacao: string; status: StatusCheque; conta: string; liquidado: boolean; dataLiquidacao: string;
  movimentacoes: Array<{ data: string; status: StatusCheque; conta: string; movimento: string; observacao: string }>;
};
/** O cheque já lançou no banco (compensado alguma vez): os dados não mudam e ele não se exclui. */
export const movimentou = (c: ChequeErp) => c.movimentacoes.some((m) => m.movimento);

export type FiltroCheques = { busca: string; tipo: string; status: string; de: string; ate: string };
export const FILTRO_CHEQUES: FiltroCheques = { busca: '', tipo: '', status: '', de: '', ate: '' };
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** A Consulta de Cheques: pela pesquisa (número, titular, banco ou cliente), tipo, status e vencimento; o vencimento mais novo primeiro. */
export function filtrarCheques(lista: ChequeErp[], f: FiltroCheques): ChequeErp[] {
  const busca = semAcento(f.busca.trim());
  return lista.filter((x) => (!busca || [x.numero, x.titular, x.banco, x.nomePessoa].some((v) => semAcento(v).includes(busca)))
    && (!f.tipo || x.tipo === f.tipo) && (!f.status || x.status === f.status) && (!f.de || x.vencimento >= f.de) && (!f.ate || x.vencimento <= f.ate))
    .sort((a, b) => b.vencimento.localeCompare(a.vencimento) || Number(b.codigo) - Number(a.codigo));
}

export type FormCheque = {
  tipo: 'E' | 'R'; empresa: string; pessoa: string; numero: string; banco: string; titular: string; documentoTitular: string; valor: string; data: string; vencimento: string; observacao: string;
};
export const formVazio = (hoje: string): FormCheque => ({ tipo: 'R', empresa: '', pessoa: '', numero: '', banco: '', titular: '', documentoTitular: '', valor: '', data: hoje, vencimento: '', observacao: '' });
export const formatarDoc = (d: string) => (d.length === 14 ? d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  : d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d);
export const formDoCheque = (c: ChequeErp): FormCheque => ({
  tipo: c.tipo, empresa: c.empresa, pessoa: c.pessoa, numero: c.numero, banco: c.banco, titular: c.titular, documentoTitular: formatarDoc(c.documentoTitular),
  valor: valorCampo(c.valor), data: c.data, vencimento: c.vencimento, observacao: c.observacao,
});
/** O cheque para a Function (que confere de novo, inclusive o CPF/CNPJ), ou a mensagem do primeiro problema. */
export function chequeDaFicha(f: FormCheque, hoje: string): Record<string, unknown> | string {
  const valor = lerValor(f.valor);
  if (!f.empresa) return 'Escolha a empresa.';
  if (!/^\d+$/.test(f.pessoa)) return 'Escolha o cliente/fornecedor.';
  if (!f.numero.trim()) return 'Informe o número do cheque.';
  if (!(valor > 0)) return 'Informe o valor.';
  if (f.data > hoje) return 'A data de lançamento não pode ser depois de hoje.';
  if (!f.vencimento) return 'Informe o vencimento (bom para).';
  const doc = f.documentoTitular.replace(/\D/g, '');
  if (doc && doc.length !== 11 && doc.length !== 14) return 'CPF/CNPJ do titular: 11 ou 14 números.';
  return { ...f, numero: f.numero.trim(), valor, documentoTitular: doc };
}

/** Adiantamentos: os títulos com a situação de tipo 99, pelo tipo, empresa, pessoa, período, número e situação; o mais novo primeiro. */
export type FiltroAdiantamentos = { empresa: string; pessoa: string; de: string; ate: string; numero: string; tipo: 'P' | 'R' | 'A'; situacao: 'abertos' | 'cancelados' | 'ambos' };
export const FILTRO_ADIANTAMENTOS: FiltroAdiantamentos = { empresa: '', pessoa: '', de: '', ate: '', numero: '', tipo: 'A', situacao: 'abertos' };
export function filtrarAdiantamentos(titulos: TituloErp[], f: FiltroAdiantamentos): TituloErp[] {
  const numero = f.numero.trim().toUpperCase();
  return titulos.filter((t) => (f.tipo === 'A' || t.tipo === f.tipo) && (!f.empresa || t.empresa === f.empresa) && (!f.pessoa || t.pessoa === f.pessoa)
    && (!f.de || t.emissao >= f.de) && (!f.ate || t.emissao <= f.ate) && (!numero || t.numero.includes(numero))
    && (f.situacao === 'ambos' || (f.situacao === 'cancelados') === Boolean(t.cancelamento)))
    .sort((a, b) => b.emissao.localeCompare(a.emissao) || Number(b.codigo) - Number(a.codigo));
}

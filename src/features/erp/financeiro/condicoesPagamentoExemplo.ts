import { CONDICOES_PAGAMENTO } from './titulosExemplo';

// Condições de Pagamento do ERP em demonstração (2026-11-30), como o cadastro "condicoes_pagamento" do ERP do Samuel (server/src/
// erp/cadastros/financeiro.ts; CL_/CD_Condicoes do Elevor): descrição, empresa (vazio = vale para as três), parcelas, intervalo
// de dias, primeira parcela (dias; campo do ERP, no Elevor a primeira vence no intervalo) e ativo. Geram as parcelas do título:
// a primeira vence em "primeira parcela" dias e as outras a cada "intervalo" dias (parcelasDaCondicao, titulosExemplo.ts). As de
// exemplo são as do Lançamento de Títulos (CONDICOES_PAGAMENTO) e mais duas para os filtros: uma só da Artebase e uma inativa.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_CONDICOES = 'Demonstração: as condições são as do Lançamento de Títulos de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
export const AJUDA_CONDICOES = 'Gera as parcelas do título: a primeira vence em "primeira parcela" dias e as outras a cada "intervalo" dias.';

export type CondicaoPagamento = { id: number; descricao: string; empresa: number | null; parcelas: number; intervalo: number; primeira: number; ativo: boolean };
export const CONDICOES_EXEMPLO: CondicaoPagamento[] = [
  ...CONDICOES_PAGAMENTO.map((c) => ({ ...c, empresa: null, ativo: true })),
  { id: 5, descricao: '15/30/45 DIAS', empresa: 2, parcelas: 3, intervalo: 15, primeira: 15, ativo: true },
  { id: 6, descricao: '120 DIAS', empresa: null, parcelas: 1, intervalo: 0, primeira: 120, ativo: false },
];
export const condicaoExemplo = (id: string | number | undefined) => CONDICOES_EXEMPLO.find((c) => String(c.id) === String(id)) ?? null;

export type FiltroCondicoes = { empresa: string; texto: string; situacao: 'sim' | 'nao' | '' };
export const FILTRO_CONDICOES: FiltroCondicoes = { empresa: '', texto: '', situacao: 'sim' };
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): Empresa igual à escolhida (a condição sem empresa não entra quando se escolhe uma),
 * a pesquisa na descrição e a situação (Ativos, Inativos ou Ambos), pelo código. */
export function filtrarCondicoes(f: FiltroCondicoes) {
  const t = semAcento(f.texto.trim());
  return CONDICOES_EXEMPLO.filter((c) => (!f.empresa || c.empresa === Number(f.empresa)) && (!t || semAcento(c.descricao).includes(t))
    && (!f.situacao || c.ativo === (f.situacao === 'sim'))).sort((a, b) => a.id - b.id);
}

/** Conferência do Gravar, como no ERP do Samuel: Descrição obrigatória; Parcelas de 1 a 360; Intervalo e Primeira Parcela de 0 a 3650 dias. */
export function conferirCondicao(c: { descricao: string; parcelas: string; intervalo: string; primeira: string }): string {
  if (!c.descricao.trim()) return 'Informe a Descrição.';
  const inteiro = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
  const parcelas = inteiro(c.parcelas);
  if (!(parcelas >= 1 && parcelas <= 360)) return 'Parcelas: um número de 1 a 360.';
  const intervalo = inteiro(c.intervalo);
  if (!(intervalo >= 0 && intervalo <= 3650)) return 'Intervalo de Dias: um número de 0 a 3650.';
  const primeira = inteiro(c.primeira);
  if (!(primeira >= 0 && primeira <= 3650)) return 'Primeira Parcela (dias): um número de 0 a 3650.';
  return '';
}

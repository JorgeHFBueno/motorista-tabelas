// Situações de Títulos do ERP em demonstração (2026-11-30), como o cadastro "situacoes_titulo" do ERP do Samuel (server/src/
// erp/cadastros/financeiro.ts; FN_SituacaoTitulos do Elevor): descrição, abreviatura, se é a situação padrão do título novo e
// se está ativa. As de exemplo são as que os títulos de exemplo usam (SITUACOES_TITULO) e as outras do Elevor que o ERP do
// Samuel traz (Liquidação Duvidosa, Recompra de títulos, Título Descontado). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_SITUACOES = 'Demonstração: as situações são as dos títulos de exemplo e as do Elevor, e nada é gravado. Os dados reais virão do Elevor.';

export type SituacaoTitulo = { id: number; descricao: string; abreviatura: string; padrao: boolean; ativo: boolean };
const sit = (id: number, descricao: string, abreviatura: string, padrao = false): SituacaoTitulo => ({ id, descricao, abreviatura, padrao, ativo: true });
export const SITUACOES_TITULO_EXEMPLO: SituacaoTitulo[] = [
  sit(1, 'NORMAL', 'NOR', true), sit(2, 'CRÉDITO/ADIANTAMENTO', 'CRE'), sit(3, 'LIQUIDAÇÃO DUVIDOSA', 'LD'), sit(4, 'RECOMPRA DE TÍTULOS', 'REC'),
  sit(5, 'TÍTULO DESCONTADO', 'DES'), sit(6, 'EM NEGOCIAÇÃO', 'NEG'), sit(7, 'PROTESTADO', 'PRO'),
];
export const situacaoTituloExemplo = (id: string | number | undefined) => SITUACOES_TITULO_EXEMPLO.find((s) => String(s.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): a pesquisa na descrição ou na abreviatura, pelo código. */
export const filtrarSituacoes = (texto: string) => {
  const t = semAcento(texto.trim());
  return SITUACOES_TITULO_EXEMPLO.filter((s) => !t || semAcento(s.descricao).includes(t) || semAcento(s.abreviatura).includes(t)).sort((a, b) => a.id - b.id);
};

/** Conferência do Gravar, como no ERP do Samuel: Descrição obrigatória; Abreviatura com até 6 letras. */
export function conferirSituacao(s: { descricao: string; abreviatura: string }): string {
  if (!s.descricao.trim()) return 'Informe a Descrição.';
  if (s.abreviatura.trim().length > 6) return 'A Abreviatura tem até 6 letras.';
  return '';
}

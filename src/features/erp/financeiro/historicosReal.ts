// Históricos com dados reais (2026-12-08): erp-catalogos/historicos, da limpeza de 360-historicos (tools/erp-elevor/
// limpezaFinanceiroContas.ts): { codigo, descricao, ativo } em texto ('1' ou '' no ativo); o Elevor não tem Ativo, e todos vieram
// ativos. O código do histórico novo vem da Function erpCatalogoGravar. Funções puras (sem Firebase), usadas pela consulta e pela ficha.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type HistoricoReal = Record<string, string>;
export const AJUDA_HISTORICOS_REAIS = 'Textos padrão usados nos lançamentos (ex.: "PAGO CONFORME DARF"). O código do histórico novo é dado ao gravar; só se exclui o que não está em uso.';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Consulta (como a do ERP do Samuel): Cod exato e Descrição por parte, pelo código. */
export function filtrarHistoricosReais(itens: HistoricoReal[], codigo: string, descricao: string): HistoricoReal[] {
  const t = semAcento(descricao.trim());
  const cod = codigo.trim();
  return itens.filter((h) => (!/^\d+$/.test(cod) || Number(h.codigo) === Number(cod)) && (!t || semAcento(h.descricao ?? '').includes(t)))
    .sort((a, b) => Number(a.codigo) - Number(b.codigo));
}

/** Conferência antes de gravar (a Function confere de novo): Descrição obrigatória, até 200 letras. */
export function conferirHistoricoReal(descricao: string): string {
  if (!descricao.trim()) return 'Informe a Descrição.';
  if (descricao.trim().replace(/\s+/g, ' ').length > 200) return 'A Descrição tem até 200 letras.';
  return '';
}

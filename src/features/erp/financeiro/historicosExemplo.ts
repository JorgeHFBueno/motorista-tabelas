import { HISTORICOS_PADRAO } from './fluxoExemplo';

// Históricos do ERP em demonstração (2026-11-30), como o cadastro "historicos" do ERP do Samuel (server/src/erp/cadastros/
// financeiro.ts; CL_/CD_Historicos do Elevor): textos padrão usados nos lançamentos de Bancos/Caixa e na Integração
// Contabilidade dos Tipos de Documentos. Os de exemplo são os HISTORICOS_PADRAO do Bancos/Caixa, com o código na mesma ordem em
// que os Tipos de Documentos os mostram. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_HISTORICOS = 'Demonstração: os históricos são os do Bancos/Caixa de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
export const AJUDA_HISTORICOS = 'Textos padrão usados nos lançamentos de Bancos/Caixa (ex.: "TRANSFERÊNCIA BANCÁRIA ENTRE BANCOS").';

export type Historico = { id: number; descricao: string; ativo: boolean };
export const HISTORICOS_EXEMPLO: Historico[] = HISTORICOS_PADRAO.map((descricao, i) => ({ id: i + 1, descricao, ativo: true }));
export const historicoExemplo = (id: string | number | undefined) => HISTORICOS_EXEMPLO.find((h) => String(h.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): Cod exato e Descrição por parte, pelo código. */
export function filtrarHistoricos(codigo: string, descricao: string) {
  const t = semAcento(descricao.trim());
  const cod = codigo.trim();
  return HISTORICOS_EXEMPLO.filter((h) => (!/^\d+$/.test(cod) || h.id === Number(cod)) && (!t || semAcento(h.descricao).includes(t)))
    .sort((a, b) => a.id - b.id);
}

/** Conferência do Gravar, como no ERP do Samuel: Descrição obrigatória (até 200 letras). */
export function conferirHistorico(descricao: string): string {
  if (!descricao.trim()) return 'Informe a Descrição.';
  if (descricao.trim().length > 200) return 'A Descrição tem até 200 letras.';
  return '';
}

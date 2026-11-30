// Centros de Custo do ERP em demonstração (2026-11-30), como o cadastro "centros_custo" do ERP do Samuel (server/src/erp/cadastros/
// financeiro.ts; CL_/CD_CentrosCusto do Elevor): empresa padrão, descrição e a situação de três estados do Elevor (ativo é só
// "Ativo", como o gatilho situacao_para_ativo do ERP). O centro de custo entra nos relatórios e na contabilidade; cada obra é um
// subcentro do centro OBRAS. A lista de subcentros ligados ao centro (">> Adicionar" do Elevor) ficou de fora, como no ERP do
// Samuel. Os de exemplo são os que os títulos e o banco de exemplo usam (CENTROS_CUSTO) e mais Comercial e Frota (desativado).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_CENTROS = 'Demonstração: os centros de custo são os dos títulos e do banco de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
export const AJUDA_CENTROS = 'Centro de custo entra nos relatórios e na contabilidade. Cada obra é um subcentro do centro 4 - OBRAS.';
export const SITUACOES_CENTRO = ['Ativo', 'Desativar apenas para novos lançamentos', 'Desativar para novos lançamentos e relatórios'];

export type CentroCusto = { id: number; descricao: string; empresa: number | null; situacao: string };
export const ativoCentro = (c: CentroCusto) => c.situacao === 'Ativo';
export const CENTROS_EXEMPLO: CentroCusto[] = [
  { id: 1, descricao: 'FÁBRICA', empresa: 1, situacao: 'Ativo' }, { id: 2, descricao: 'ADMINISTRATIVO', empresa: null, situacao: 'Ativo' },
  { id: 3, descricao: 'COMERCIAL', empresa: null, situacao: 'Ativo' }, { id: 4, descricao: 'OBRAS', empresa: null, situacao: 'Ativo' },
  { id: 5, descricao: 'FROTA', empresa: null, situacao: 'Desativar apenas para novos lançamentos' },
];
export const centroExemplo = (id: string | number | undefined) => CENTROS_EXEMPLO.find((c) => String(c.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): a pesquisa na descrição e a situação (Todos, Ativos ou Inativos; abre em Ativos), pelo código. */
export function filtrarCentros(texto: string, situacao: '' | 'sim' | 'nao') {
  const t = semAcento(texto.trim());
  return CENTROS_EXEMPLO.filter((c) => (!situacao || ativoCentro(c) === (situacao === 'sim')) && (!t || semAcento(c.descricao).includes(t)))
    .sort((a, b) => a.id - b.id);
}

/** Conferência do Gravar, como no ERP do Samuel: Descrição e Situação obrigatórias. */
export function conferirCentro(c: { descricao: string; situacao: string }): string {
  if (!c.descricao.trim()) return 'Informe a Descrição.';
  if (!SITUACOES_CENTRO.includes(c.situacao)) return 'Escolha a Situação.';
  return '';
}

// ---------------- Sub Centros de Custo (CL_/CD_SubCentrosCusto) ----------------
// Como o cadastro "subcentros_custo" do ERP do Samuel: descrição e a mesma situação de três estados. Só gerencial (não vai para a
// contabilidade); as obras ficam ligadas ao subcentro. Os de exemplo são os que os títulos de exemplo usam (rateio.subcentro) e
// mais Ponte Rolante 2 e Caminhão Munck (desativado).

export const AVISO_SUBCENTROS = 'Demonstração: os subcentros de custo são os dos títulos de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
export const AJUDA_SUBCENTROS = 'Só gerencial (não vai para a contabilidade). As obras ficam ligadas ao subcentro em Cadastros > Obras.';
export type SubcentroCusto = { id: number; descricao: string; situacao: string };
export const SUBCENTROS_EXEMPLO: SubcentroCusto[] = [
  { id: 1, descricao: 'PONTE ROLANTE 1', situacao: 'Ativo' }, { id: 2, descricao: 'RESIDENCIAL EXEMPLO', situacao: 'Ativo' },
  { id: 3, descricao: 'OBRA CENTRO', situacao: 'Ativo' }, { id: 4, descricao: 'PONTE ROLANTE 2', situacao: 'Ativo' },
  { id: 5, descricao: 'CAMINHÃO MUNCK', situacao: 'Desativar para novos lançamentos e relatórios' },
];
export const subcentroExemplo = (id: string | number | undefined) => SUBCENTROS_EXEMPLO.find((s) => String(s.id) === String(id)) ?? null;
/** Consulta (como a do ERP do Samuel): a pesquisa na descrição e a situação (Todos, Ativos ou Inativos; abre em Ativos), pelo código. */
export function filtrarSubcentros(texto: string, situacao: '' | 'sim' | 'nao') {
  const t = semAcento(texto.trim());
  return SUBCENTROS_EXEMPLO.filter((s) => (!situacao || (s.situacao === 'Ativo') === (situacao === 'sim')) && (!t || semAcento(s.descricao).includes(t)))
    .sort((a, b) => a.id - b.id);
}

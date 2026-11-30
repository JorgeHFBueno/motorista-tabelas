import { SUBCENTROS_EXEMPLO } from '../financeiro/centrosCustoExemplo';

// Obras do ERP em demonstração (2026-11-30), como as do ERP do Samuel (web/src/erp/Obras.tsx e os cadastros "obras", server/src/
// erp/cadastros/pessoas.ts, e "fases_obra", gerais.ts). São telas só do ERP (no Elevor a obra é um subcentro do centro 4 - OBRAS):
// a ficha da obra liga o subcentro de custo, a sigla e o código no Plannix e o item do quadro GESTÃO DE OBRAS — no ERP do Samuel,
// do monday; aqui, do Friday, porque o monday foi aposentado e a obra nasce no Friday. As de exemplo são as obras dos títulos de
// exemplo (os subcentros Obra Centro e Residencial Exemplo) e uma inativa. Decisão do responsável (2026-11-30): com gravação, a obra do
// ERP é a própria obras-v2 (sem coleção erp-obras). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp e 01_FIRESTORE/COLECOES/obras-v2.md.

export const AVISO_OBRAS = 'Demonstração: as obras são as dos títulos de exemplo, e nada é gravado. No painel, a obra nasce no Friday (GESTÃO DE OBRAS).';
export const AJUDA_OBRAS = 'Ficha única da obra: liga o subcentro de custo do ERP, a sigla do Plannix e o item do quadro GESTÃO DE OBRAS do Friday.';

export type ObraErp = {
  id: number; nome: string; situacao: 'ativa' | 'inativa'; empresa: number | null; cliente: string; subcentro: number | null;
  plannixSigla: string; plannixCodigo: number | null; itemFriday: string;
};
const subcentro = (descricao: string) => SUBCENTROS_EXEMPLO.find((s) => s.descricao === descricao)?.id ?? null;
export const OBRAS_EXEMPLO: ObraErp[] = [
  { id: 1, nome: 'OBRA CENTRO', situacao: 'ativa', empresa: 1, cliente: 'Construtora Exemplo Ltda', subcentro: subcentro('OBRA CENTRO'), plannixSigla: 'OCE', plannixCodigo: 101, itemFriday: '' },
  { id: 2, nome: 'RESIDENCIAL EXEMPLO', situacao: 'ativa', empresa: 1, cliente: 'Condomínio Residencial Exemplo', subcentro: subcentro('RESIDENCIAL EXEMPLO'), plannixSigla: 'REX', plannixCodigo: 102, itemFriday: '' },
  { id: 3, nome: 'GALPÃO LOGÍSTICO EXEMPLO', situacao: 'inativa', empresa: 2, cliente: 'Construtora Exemplo Ltda', subcentro: null, plannixSigla: '', plannixCodigo: null, itemFriday: '' },
];
export const obraExemplo = (id: string | number | undefined) => OBRAS_EXEMPLO.find((o) => String(o.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta de Obras (como a do ERP do Samuel): a pesquisa no nome ou na sigla do Plannix e a situação (Ativas, Inativas ou Ambas), pelo nome. */
export function filtrarObras(texto: string, situacao: '' | 'ativa' | 'inativa') {
  const t = semAcento(texto.trim());
  return OBRAS_EXEMPLO.filter((o) => (!situacao || o.situacao === situacao) && (!t || semAcento(o.nome).includes(t) || semAcento(o.plannixSigla).includes(t)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
/** Conferência do Gravar, como no ERP do Samuel: Nome e Situação obrigatórios; Sigla até 20; Código do Plannix inteiro. */
export function conferirObra(o: { nome: string; situacao: string; sigla: string; codigo: string }): string {
  if (!o.nome.trim()) return 'Informe o Nome.';
  if (o.situacao !== 'Ativa' && o.situacao !== 'Inativa') return 'Escolha a Situação.';
  if (o.sigla.trim().length > 20) return 'A Sigla no Plannix tem até 20 letras.';
  if (o.codigo.trim() && !/^\d+$/.test(o.codigo.trim())) return 'O Código da obra no Plannix é um número.';
  return '';
}

// ---------------- Fases da Obra (cadastro "fases_obra") ----------------
// Pavimentos, fases e subfases usados para dividir os itens do pedido e montar as cargas.

export const AJUDA_FASES = 'Pavimentos, fases e subfases usados para dividir os itens do pedido e montar as cargas.';
export const TIPOS_FASE = ['Pavimento', 'Fase', 'SubFase'];
export type FaseObra = { id: number; descricao: string; tipo: string; ativo: boolean };
export const FASES_EXEMPLO: FaseObra[] = [
  { id: 1, descricao: 'TÉRREO', tipo: 'Pavimento', ativo: true }, { id: 2, descricao: '1º PAVIMENTO', tipo: 'Pavimento', ativo: true },
  { id: 3, descricao: 'COBERTURA', tipo: 'Pavimento', ativo: true }, { id: 4, descricao: 'FUNDAÇÃO', tipo: 'Fase', ativo: true },
  { id: 5, descricao: 'ESTRUTURA', tipo: 'Fase', ativo: true }, { id: 6, descricao: 'PILARES', tipo: 'SubFase', ativo: true },
  { id: 7, descricao: 'VIGAS', tipo: 'SubFase', ativo: true }, { id: 8, descricao: 'LAJES', tipo: 'SubFase', ativo: true },
  { id: 9, descricao: 'MEZANINO', tipo: 'Pavimento', ativo: false },
];
export const faseExemplo = (id: string | number | undefined) => FASES_EXEMPLO.find((f) => String(f.id) === String(id)) ?? null;
/** Consulta (como a do ERP do Samuel): pesquisa na descrição, Tipo e Situação (abre em Ativos), pelo tipo e depois pela descrição. */
export function filtrarFases(texto: string, tipo: string, situacao: '' | 'sim' | 'nao') {
  const t = semAcento(texto.trim());
  return FASES_EXEMPLO.filter((f) => (!tipo || f.tipo === tipo) && (!situacao || f.ativo === (situacao === 'sim')) && (!t || semAcento(f.descricao).includes(t)))
    .sort((a, b) => TIPOS_FASE.indexOf(a.tipo) - TIPOS_FASE.indexOf(b.tipo) || a.descricao.localeCompare(b.descricao, 'pt-BR'));
}
/** Conferência do Gravar: Descrição obrigatória (até 60 letras). */
export function conferirFase(descricao: string): string {
  if (!descricao.trim()) return 'Informe a Descrição.';
  if (descricao.trim().length > 60) return 'A Descrição tem até 60 letras.';
  return '';
}

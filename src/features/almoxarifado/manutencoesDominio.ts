// Almoxarifado › Manutenções (2026-12-02): a lista das manutenções feitas nos itens do almoxarifado, digitada à mão.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/almoxarifado-manutencoes.md. Regras puras (sem Firebase), para os testes.

export type PessoaRef = { uid: string; nome: string };

export type ManutencaoAlmoxarifado = {
  id: string;
  numeroItem: string;
  nomeItem: string;
  descricao: string;
  /** AAAA-MM-DD. */
  data: string;
  /** Quem está ou estava usando o item (texto livre; pode vir das sugestões do Friday). Opcional. */
  emUsoPor: string;
  criadoPor: PessoaRef | null;
  atualizadoPor: PessoaRef | null;
};

export type ManutencaoForm = { numeroItem: string; nomeItem: string; descricao: string; data: string; emUsoPor: string };

export const LIMITES = { numeroItem: 40, nomeItem: 200, descricao: 2000, emUsoPor: 200 } as const;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const pessoa = (v: unknown): PessoaRef | null => {
  const p = v as Partial<PessoaRef> | null;
  return p && typeof p.uid === 'string' && typeof p.nome === 'string' ? { uid: p.uid, nome: p.nome } : null;
};

/** Hoje em AAAA-MM-DD, no fuso de quem usa a tela. */
export function hojeIso(agora = new Date()): string {
  const d = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 10);
}

export const formVazio = (agora = new Date()): ManutencaoForm => ({ numeroItem: '', nomeItem: '', descricao: '', data: hojeIso(agora), emUsoPor: '' });

export const manutencaoParaForm = (m: ManutencaoAlmoxarifado): ManutencaoForm =>
  ({ numeroItem: m.numeroItem, nomeItem: m.nomeItem, descricao: m.descricao, data: m.data, emUsoPor: m.emUsoPor });

export function manutencaoDoDocumento(id: string, d: Record<string, unknown>): ManutencaoAlmoxarifado {
  return {
    id,
    numeroItem: texto(d.numeroItem),
    nomeItem: texto(d.nomeItem),
    descricao: texto(d.descricao),
    data: DATA.test(texto(d.data)) ? texto(d.data) : '',
    emUsoPor: texto(d.emUsoPor),
    criadoPor: pessoa(d.criadoPor),
    atualizadoPor: pessoa(d.atualizadoPor),
  };
}

/** Os campos como vão para o documento (sem espaços nas pontas; "Em uso por" vazio vai como ''). */
export const camposDoForm = (f: ManutencaoForm): ManutencaoForm => ({
  numeroItem: f.numeroItem.trim(), nomeItem: f.nomeItem.trim(), descricao: f.descricao.trim(), data: f.data,
  emUsoPor: f.emUsoPor.trim().replace(/\s+/g, ' '),
});

/** O problema do formulário, ou null se pode gravar. */
export function validarManutencao(f: ManutencaoForm, agora = new Date()): string | null {
  const c = camposDoForm(f);
  if (!c.numeroItem) return 'Informe o número do item.';
  if (c.numeroItem.length > LIMITES.numeroItem) return `O número do item tem no máximo ${LIMITES.numeroItem} caracteres.`;
  if (!c.nomeItem) return 'Informe o nome do item.';
  if (c.nomeItem.length > LIMITES.nomeItem) return `O nome do item tem no máximo ${LIMITES.nomeItem} caracteres.`;
  if (!c.descricao) return 'Informe o que foi feito.';
  if (c.descricao.length > LIMITES.descricao) return `"O que foi feito" tem no máximo ${LIMITES.descricao} caracteres.`;
  if (!DATA.test(c.data) || Number.isNaN(Date.parse(`${c.data}T12:00:00Z`))) return 'Informe quando foi feito.';
  if (c.data > hojeIso(agora)) return 'A data não pode ser no futuro.';
  if (c.emUsoPor.length > LIMITES.emUsoPor) return `"Em uso por" tem no máximo ${LIMITES.emUsoPor} caracteres.`;
  return null;
}

/** Mais recentes primeiro; no mesmo dia, pelo número do item. */
export function ordenarManutencoes(lista: readonly ManutencaoAlmoxarifado[]): ManutencaoAlmoxarifado[] {
  return [...lista].sort((a, b) => b.data.localeCompare(a.data)
    || a.numeroItem.localeCompare(b.numeroItem, 'pt-BR', { numeric: true }) || a.id.localeCompare(b.id));
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca na tela (sobre o que já foi lido): número, nome, o que foi feito ou quem usa. */
export function filtrarManutencoes(lista: readonly ManutencaoAlmoxarifado[], busca: string): ManutencaoAlmoxarifado[] {
  const b = semAcento(busca.trim());
  if (!b) return [...lista];
  return lista.filter((m) => semAcento(`${m.numeroItem} ${m.nomeItem} ${m.descricao} ${m.emUsoPor}`).includes(b));
}

/** AAAA-MM-DD → dd/mm/aaaa. */
export const dataBr = (iso: string) => (DATA.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');

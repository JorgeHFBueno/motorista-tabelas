// Almoxarifado › Movimentação (2026-12-11): quem entra no almoxarifado, quando sai e por quê. Um registro por visita:
// "Entrou" abre, "Saiu" fecha com o motivo. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/almoxarifado-movimentacoes.md.
// Regras puras (sem Firebase), para os testes.

export type PessoaRef = { uid: string; nome: string };
/** Quem entrou: o item do quadro do Friday (id e nome). */
export type PessoaFriday = { id: string; nome: string };

export type Movimentacao = {
  id: string;
  pessoa: PessoaFriday;
  entrouEm: Date | null;
  entradaPor: PessoaRef | null;
  saiuEm: Date | null;
  saidaPor: PessoaRef | null;
  motivo: string;
};

export const LIMITE_MOTIVO = 500;

const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const pessoaRef = (v: unknown): PessoaRef | null => {
  const p = v as Partial<PessoaRef> | null;
  return p && typeof p.uid === 'string' && typeof p.nome === 'string' ? { uid: p.uid, nome: p.nome } : null;
};
const data = (v: unknown): Date | null => {
  if (v instanceof Date) return v;
  const t = v as { toDate?: () => Date } | null;
  return t && typeof t.toDate === 'function' ? t.toDate() : null;
};

export function movimentacaoDoDocumento(id: string, d: Record<string, unknown>): Movimentacao {
  const p = (d.pessoa ?? {}) as Record<string, unknown>;
  return {
    id,
    pessoa: { id: texto(p.id), nome: texto(p.nome) },
    entrouEm: data(d.entrouEm),
    entradaPor: pessoaRef(d.entradaPor),
    saiuEm: data(d.saiuEm),
    saidaPor: pessoaRef(d.saidaPor),
    motivo: texto(d.motivo),
  };
}

export const aberta = (m: Movimentacao) => !m.saiuEm;

/** As visitas abertas, pela pessoa (se houver duas, vale a mais antiga: é a que precisa ser fechada primeiro). */
export function abertasPorPessoa(lista: readonly Movimentacao[]): Map<string, Movimentacao> {
  const mapa = new Map<string, Movimentacao>();
  for (const m of ordenarMovimentacoes(lista).reverse()) if (aberta(m) && !mapa.has(m.pessoa.id)) mapa.set(m.pessoa.id, m);
  return mapa;
}

/** Mais recentes primeiro. */
export function ordenarMovimentacoes(lista: readonly Movimentacao[]): Movimentacao[] {
  return [...lista].sort((a, b) => (b.entrouEm?.getTime() ?? Infinity) - (a.entrouEm?.getTime() ?? Infinity) || a.id.localeCompare(b.id));
}

const dois = (n: number) => String(n).padStart(2, '0');

/** hh:mm dd/MM, no fuso de quem usa a tela. */
export const horaDia = (d: Date | null) => (d ? `${dois(d.getHours())}:${dois(d.getMinutes())} ${dois(d.getDate())}/${dois(d.getMonth() + 1)}` : '—');

/** "Fulano entrou no almoxarifado às hh:mm dd/MM[, saiu às hh:mm dd/MM. O motivo foi …]". */
export function fraseMovimentacao(m: Movimentacao): string {
  const entrada = `${m.pessoa.nome} entrou no almoxarifado às ${horaDia(m.entrouEm)}`;
  return m.saiuEm ? `${entrada}, saiu às ${horaDia(m.saiuEm)}. O motivo foi ${m.motivo}` : `${entrada}.`;
}

/** Quanto tempo ficou (ou está) lá dentro: "12 min", "1 h 05 min". */
export function tempoDentro(m: Movimentacao, agora = new Date()): string {
  if (!m.entrouEm) return '—';
  const min = Math.max(0, Math.floor(((m.saiuEm ?? agora).getTime() - m.entrouEm.getTime()) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${dois(min % 60)} min`;
}

/** O motivo como vai para o documento (sem espaços nas pontas). */
export const motivoLimpo = (motivo: string) => motivo.trim();

/** O problema do motivo, ou null se pode gravar. */
export function validarMotivo(motivo: string): string | null {
  const m = motivoLimpo(motivo);
  if (!m) return 'Escreva o motivo.';
  if (m.length > LIMITE_MOTIVO) return `O motivo tem no máximo ${LIMITE_MOTIVO} caracteres.`;
  return null;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * A lista da tela: as pessoas do quadro e quem está lá dentro mas saiu do quadro; quem está lá dentro primeiro (pela hora
 * em que entrou), depois em ordem de nome. A busca filtra pelo nome, sem diferença de acento e maiúsculas.
 */
export function pessoasDaTela(pessoas: readonly PessoaFriday[], abertas: ReadonlyMap<string, Movimentacao>, busca = ''): PessoaFriday[] {
  const todas = new Map(pessoas.map((p) => [p.id, p]));
  for (const m of abertas.values()) if (!todas.has(m.pessoa.id)) todas.set(m.pessoa.id, m.pessoa);
  const b = semAcento(busca.trim());
  const hora = (p: PessoaFriday) => abertas.get(p.id)?.entrouEm?.getTime() ?? 0;
  return [...todas.values()]
    .filter((p) => !b || semAcento(p.nome).includes(b))
    .sort((a, c) => Number(abertas.has(c.id)) - Number(abertas.has(a.id)) || hora(a) - hora(c) || a.nome.localeCompare(c.nome, 'pt-BR'));
}

/** Hoje em AAAA-MM-DD, no fuso de quem usa a tela. */
export function hojeIso(agora = new Date()): string {
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/** O começo do dia AAAA-MM-DD e o do dia seguinte, no fuso de quem usa a tela. */
export function limitesDoDia(iso: string): { inicio: Date; fim: Date } {
  const [a, m, d] = iso.split('-').map(Number);
  return { inicio: new Date(a, m - 1, d), fim: new Date(a, m - 1, d + 1) };
}

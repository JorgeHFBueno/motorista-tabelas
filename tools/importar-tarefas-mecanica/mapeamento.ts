// Importação do quadro TAREFAS do Friday (1793804409406087) para mecanica-tarefas (2026-12-17). Contrato: The Manuscript,
// 01_FIRESTORE/COLECOES/mecanica-tarefas.md (seção "Importação do Friday"). Só regras puras: importar.ts lê e grava.
//
// Colunas do quadro: Frota (ligação ao quadro FROTA, que aponta veiculos-v2), KM, Pessoa, Status, Data, Controle de tempo,
// Cronograma (período), Status 1 (mecânico de fora), Priority e Lista suspensa (vazia). Grupos TAREFAS e TAREFAS FINALIZADAS.
import type { PrioridadeId, SessaoFriday, StatusId, VeiculoRef } from '../../src/features/cronograma-mecanica/tarefasDominio';

export type ItemFriday = {
  id: number; grupo_id: number; nome: string; valores?: string | Record<string, unknown> | null; item_pai_id?: number | null;
  criado_por?: string | null; criado_em?: string | null; atualizado_em?: string | null; arquivado_em?: string | null; excluido_em?: string | null;
};
export type GrupoFriday = { id: number; nome: string };
export type ColunaFriday = { id: number; titulo: string; tipo: string; config?: string | Record<string, unknown> | null };

export type Entrada = {
  itens: ItemFriday[]; grupos: GrupoFriday[]; colunas: ColunaFriday[];
  /** Item do quadro FROTA → veículo do cadastro (pelo vínculo do item). */
  veiculoDoItemFrota: Record<number, VeiculoRef>;
  /** Nome de cada funcionarios/{id} citado (pessoas, autores, quem registrou tempo). */
  nomes: Record<string, string>;
  /** Ids (de funcionarios) com a credencial mecanico: só estes viram "Mecânico" da tarefa. */
  mecanicos: string[];
};

export type TarefaImportada = {
  docId: string;
  nome: string;
  veiculo: VeiculoRef | null;
  categoria: null;
  prioridade: PrioridadeId | null;
  status: StatusId;
  aberta: boolean;
  mecanicos: { uid: string; nome: string }[];
  data: string | null;
  observacao: string;
  manutencaoId: null;
  comecadaEm: null;
  comecadaPor: null;
  concluidaEm: string | null;
  origem: 'friday';
  friday: { itemId: number; pessoas: string[]; sessoes: SessaoFriday[] };
  /** ISO com o fuso de Brasília (o Friday grava a hora local). */
  criadoEm: string | null;
  criadoPor: { uid: string; nome: string } | null;
};

export type Fora = { item: number; nome: string; motivo: string };

const json = (v: unknown): Record<string, unknown> => {
  if (v && typeof v === 'object') return v as Record<string, unknown>;
  if (typeof v === 'string' && v.trim()) { try { return JSON.parse(v) as Record<string, unknown>; } catch { return {}; } }
  return {};
};
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const dia = (v: unknown) => (typeof v === 'string' && DIA.test(v.slice(0, 10)) ? v.slice(0, 10) : null);

/** Status do Friday (id do rótulo) → status da tarefa. Finalizada (pelo grupo) é sempre Feito. */
const STATUS_FRIDAY: Record<string, StatusId> = {
  1: 'andamento', 3: 'parado', 2: 'feito', 8: 'orcamento', 13: 'pecas', 15: 'aguardando', 6: 'aguardando', 4: 'aguardando',
  5: 'retifica', 7: 'retorno_patio', 9: 'cotacao',
};
export function statusDoFriday(valor: unknown, finalizada: boolean): StatusId {
  if (finalizada) return 'feito';
  return STATUS_FRIDAY[String(valor ?? '')] ?? 'aguardando';
}

/** Priority do Friday → prioridade; Emprestado, Devolvido, EM FUNÇÃO e vazio ficam sem. */
const PRIORIDADE_FRIDAY: Record<string, PrioridadeId> = { 11: 'critica', 111: 'alta', 110: 'media', 8: 'baixa' };
export const prioridadeDoFriday = (valor: unknown): PrioridadeId | null => PRIORIDADE_FRIDAY[String(valor ?? '')] ?? null;

/** 'AAAA-MM-DD HH:MM:SS' (hora de Brasília, como o Friday grava) → ISO com -03:00. */
export function instanteFriday(v: unknown): string | null {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/.exec(v) : null;
  if (!m) return null;
  return `${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}-03:00`;
}

/** Dia em Brasília de um instante ISO (UTC). */
const diaBrasilia = (iso: string) => new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 10);

export function mapearQuadro(e: Entrada): { tarefas: TarefaImportada[]; fora: Fora[] } {
  const col = (titulo: string) => e.colunas.find((c) => c.titulo === titulo)?.id;
  const [cFrota, cKm, cPessoa, cStatus, cData, cTempo, cCrono, cStatus1, cPrioridade] = [
    'Frota', 'KM', 'Pessoa', 'Status', 'Data', 'Controle de tempo', 'Cronograma', 'Status 1', 'Priority',
  ].map(col);
  const rotulosFora = json(e.colunas.find((c) => c.id === cStatus1)?.config).rotulos;
  const deFora = (v: unknown) => (Array.isArray(rotulosFora) ? rotulosFora : []).map(json).find((r) => String(r.id) === String(v ?? ''))?.texto;
  const finalizados = new Set(e.grupos.filter((g) => /finalizad/i.test(g.nome)).map((g) => g.id));
  const nome = (id: string) => e.nomes[id] ?? id;
  const tarefas: TarefaImportada[] = [];
  const fora: Fora[] = [];

  for (const i of e.itens) {
    if (i.excluido_em || i.arquivado_em) { fora.push({ item: i.id, nome: i.nome, motivo: i.excluido_em ? 'na lixeira' : 'arquivado' }); continue; }
    if (i.item_pai_id) { fora.push({ item: i.id, nome: i.nome, motivo: 'subitem' }); continue; }
    const v = json(i.valores);
    const texto = (i.nome ?? '').trim();
    if (!texto) { fora.push({ item: i.id, nome: i.nome, motivo: 'sem nome' }); continue; }
    const pegar = (c: number | undefined) => (c == null ? undefined : v[String(c)]);

    const frota = pegar(cFrota);
    const itemFrota = Array.isArray(frota) ? frota.find((x) => typeof x === 'number' && e.veiculoDoItemFrota[x]) : undefined;
    const pessoas = Array.isArray(pegar(cPessoa)) ? (pegar(cPessoa) as unknown[]).filter((p): p is string => typeof p === 'string') : [];
    const status = statusDoFriday(pegar(cStatus), finalizados.has(i.grupo_id));
    const crono = json(pegar(cCrono));
    const sessoes = (Array.isArray(json(pegar(cTempo)).sessoes) ? (json(pegar(cTempo)).sessoes as unknown[]) : []).map(json)
      .filter((s) => typeof s.inicio === 'string')
      .map((s) => ({ inicio: s.inicio as string, fim: typeof s.fim === 'string' ? s.fim : null, por: nome(String(s.por ?? '')) }));
    const criadoEm = instanteFriday(i.criado_em);
    const ultimaSessao = sessoes.map((s) => s.fim).filter((f): f is string => Boolean(f)).sort().at(-1);
    const concluidaEm = status !== 'feito' ? null
      : (ultimaSessao ? diaBrasilia(ultimaSessao) : null) ?? dia(crono.fim) ?? dia(pegar(cData)) ?? dia(i.atualizado_em) ?? dia(i.criado_em);
    const km = pegar(cKm);
    const mecanicoDeFora = deFora(pegar(cStatus1));
    const observacao = [
      typeof km === 'number' ? `KM ${km}` : '',
      typeof mecanicoDeFora === 'string' && mecanicoDeFora.trim() ? `Mecânico de fora: ${mecanicoDeFora.trim()}` : '',
    ].filter(Boolean).join('\n');

    tarefas.push({
      docId: `friday-${i.id}`,
      nome: texto.slice(0, 300),
      veiculo: itemFrota != null ? e.veiculoDoItemFrota[itemFrota as number] : null,
      categoria: null,
      prioridade: prioridadeDoFriday(pegar(cPrioridade)),
      status,
      aberta: status !== 'feito',
      mecanicos: pessoas.filter((p) => e.mecanicos.includes(p)).map((p) => ({ uid: p, nome: nome(p) })),
      data: dia(pegar(cData)) ?? dia(crono.inicio),
      observacao,
      manutencaoId: null,
      comecadaEm: null,
      comecadaPor: null,
      concluidaEm: concluidaEm ?? null,
      origem: 'friday',
      friday: { itemId: i.id, pessoas: pessoas.map(nome), sessoes },
      criadoEm,
      criadoPor: i.criado_por ? { uid: i.criado_por, nome: nome(i.criado_por) } : null,
    });
  }
  return { tarefas, fora };
}

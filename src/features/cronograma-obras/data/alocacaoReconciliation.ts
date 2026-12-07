import { lerApoio } from '../domain/apoio';
import type { ApoioAlocacao } from '../domain/models';
import { lerNaoTrabalhados, type NaoTrabalhado } from '../domain/naoTrabalhados';

export type AlocacaoRecord = {
  id: string;
  obraId?: string;
  contratoId: string;
  mestreId: string;
  inicio: string;
  tempoPlanejado: number;
  naoTrabalhados?: NaoTrabalhado[];
  apoio?: ApoioAlocacao;
  criadoPorFuncionarioId: string;
  /** Último editor (2026-12-07): quem gravou a última mudança, o nome dele e quando (ISO, hora do servidor). */
  atualizadoPorFuncionarioId?: string;
  atualizadoPorNome?: string;
  atualizadoEm?: string;
};

/** `atualizadoEm` do Firestore (Timestamp) em ISO; ausente enquanto a hora do servidor não chegou. */
function quando(value: unknown): string | undefined {
  const data = value && typeof (value as { toDate?: unknown }).toDate === 'function' ? (value as { toDate: () => Date }).toDate() : null;
  return data && Number.isFinite(data.getTime()) ? data.toISOString() : undefined;
}

export type AlocacaoChange = { type: 'added' | 'modified' | 'removed'; id: string; data?: unknown };

function valid(data: unknown, id: string): AlocacaoRecord | null {
  const value = data as Partial<AlocacaoRecord>;
  const naoTrabalhados = lerNaoTrabalhados((data as { naoTrabalhados?: unknown } | null)?.naoTrabalhados);
  const apoio = lerApoio((data as { apoio?: unknown } | null)?.apoio);
  if (!value || (value.obraId !== undefined && typeof value.obraId !== 'string') || typeof value.contratoId !== 'string' || typeof value.mestreId !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.inicio ?? '') || !Number.isInteger(value.tempoPlanejado) || value.tempoPlanejado < 1 || typeof value.criadoPorFuncionarioId !== 'string' || !value.criadoPorFuncionarioId) return null;
  const raw = data as { atualizadoPorFuncionarioId?: unknown; atualizadoPorNome?: unknown; atualizadoEm?: unknown };
  const atualizadoEm = quando(raw.atualizadoEm);
  return {
    id, ...(typeof value.obraId === 'string' ? { obraId: value.obraId } : {}), contratoId: value.contratoId, mestreId: value.mestreId, inicio: value.inicio, tempoPlanejado: value.tempoPlanejado, ...(naoTrabalhados ? { naoTrabalhados } : {}), ...(apoio ? { apoio } : {}), criadoPorFuncionarioId: value.criadoPorFuncionarioId,
    ...(typeof raw.atualizadoPorFuncionarioId === 'string' && raw.atualizadoPorFuncionarioId ? { atualizadoPorFuncionarioId: raw.atualizadoPorFuncionarioId } : {}),
    ...(typeof raw.atualizadoPorNome === 'string' && raw.atualizadoPorNome.trim() ? { atualizadoPorNome: raw.atualizadoPorNome.trim() } : {}),
    ...(atualizadoEm ? { atualizadoEm } : {}),
  };
}

/** Applies Firestore changes without replacing records whose planning fields did not change. */
export function reconcileAlocacoes<T extends AlocacaoRecord>(current: readonly T[], changes: readonly AlocacaoChange[]): T[] {
  const next = new Map(current.map((item) => [item.id, item]));
  changes.forEach((change) => {
    if (change.type === 'removed') { next.delete(change.id); return; }
    const incoming = valid(change.data, change.id) as T | null;
    if (!incoming) { next.delete(change.id); return; }
    const previous = next.get(change.id);
    const sameOperationalFields = previous && previous.obraId === incoming.obraId && previous.contratoId === incoming.contratoId && previous.mestreId === incoming.mestreId && previous.inicio === incoming.inicio && previous.tempoPlanejado === incoming.tempoPlanejado && JSON.stringify(previous.naoTrabalhados ?? null) === JSON.stringify(incoming.naoTrabalhados ?? null) && JSON.stringify(previous.apoio ?? null) === JSON.stringify(incoming.apoio ?? null) && previous.criadoPorFuncionarioId === incoming.criadoPorFuncionarioId && previous.atualizadoPorFuncionarioId === incoming.atualizadoPorFuncionarioId && previous.atualizadoPorNome === incoming.atualizadoPorNome && previous.atualizadoEm === incoming.atualizadoEm;
    next.set(change.id, sameOperationalFields ? previous : incoming);
  });
  return [...next.values()];
}

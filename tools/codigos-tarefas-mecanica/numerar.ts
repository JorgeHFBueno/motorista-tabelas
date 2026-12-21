// Códigos MEC-MMAANN para as tarefas do Cronograma Mecânica criadas antes do código (2026-12-21). Contrato: The Manuscript,
// 01_FIRESTORE/COLECOES/mecanica-tarefas.md (seção "Código"). Só regras puras: codigos.ts lê e grava.
import type { CodigoTarefa } from '../../src/features/cronograma-mecanica/tarefasDominio';

export type TarefaSemCodigo = { id: string; criadoEm: string | null; codigo: CodigoTarefa | null };

/** Mês em Brasília (UTC-3, sem horário de verão) de um instante ISO. */
export const mesBrasilia = (iso: string) => new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 7);

/**
 * Numera, mês a mês (o da criação, em Brasília), as tarefas sem código, na ordem de criação (empate pelo id), depois do
 * maior número já dado no mês (pelo contador ou por uma tarefa que já tem código). Sem data de criação, fica de fora.
 */
export function numerar(tarefas: readonly TarefaSemCodigo[], contadores: Readonly<Record<string, number>>): {
  codigos: { id: string; codigo: CodigoTarefa }[]; contadores: Record<string, number>; semData: string[];
} {
  const ultimo: Record<string, number> = { ...contadores };
  for (const t of tarefas) if (t.codigo) ultimo[t.codigo.mes] = Math.max(ultimo[t.codigo.mes] ?? 0, t.codigo.numero);
  const sem = tarefas.filter((t) => !t.codigo && t.criadoEm)
    .sort((a, b) => a.criadoEm!.localeCompare(b.criadoEm!) || a.id.localeCompare(b.id));
  const codigos = sem.map((t) => {
    const mes = mesBrasilia(t.criadoEm!);
    ultimo[mes] = (ultimo[mes] ?? 0) + 1;
    return { id: t.id, codigo: { mes, numero: ultimo[mes] } };
  });
  return { codigos, contadores: ultimo, semData: tarefas.filter((t) => !t.codigo && !t.criadoEm).map((t) => t.id) };
}

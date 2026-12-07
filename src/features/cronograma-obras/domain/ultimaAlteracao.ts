/** Last editor of an allocation (2026-12-07): the name recorded with the last change and when (ISO, server time). */
export type UltimaAlteracao = { nome: string | null; em: string | null };

const formato = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

/** "Última alteração: Fulano, 07/12/26 15:22" (Brasília). Allocations changed before 2026-12-07 have no name: only the time. */
export function rotuloUltimaAlteracao(alteracao: UltimaAlteracao | undefined): string | null {
  if (!alteracao) return null;
  const data = alteracao.em ? new Date(alteracao.em) : null;
  const quando = data && Number.isFinite(data.getTime()) ? formato.format(data).replace(",", "") : null;
  if (!alteracao.nome && !quando) return null;
  return `Última alteração: ${[alteracao.nome, quando].filter(Boolean).join(", ")}`;
}

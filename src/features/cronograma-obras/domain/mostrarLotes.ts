import type { LoteComPreFabricados } from "../../obras/ListaLotes";

/**
 * What the LOTEs tab shows (2026-12-02), chosen in "Mostrar": **Este** (the clicked LOTE, the default), **Geral** (the
 * whole contract: every piece of every LOTE added up, and by type), **Corrido** (every LOTE, one after the other: the
 * "Todos" of the work page) or one LOTE. Only a choice over data already loaded: no extra read or Plannix call.
 */
export type MostrarLotes = "este" | "geral" | "corrido" | `lote:${string}`;

/** The LOTEs to draw for the choice; Geral is one block with the pieces of every LOTE that has them. */
export function lotesParaMostrar(lotes: LoteComPreFabricados[], mostrar: MostrarLotes, loteAtual: string, nomeContrato: string): LoteComPreFabricados[] {
  if (mostrar === "corrido") return lotes;
  if (mostrar === "geral") {
    const comPecas = lotes.filter((lote) => lote.itens !== null);
    return [{ chave: "__geral", nome: nomeContrato, status: "", coordenada: null, itens: comPecas.length ? comPecas.flatMap((lote) => lote.itens ?? []) : null, aviso: lotes.find((lote) => lote.aviso)?.aviso ?? "Nenhum LOTE com pré-fabricados no Plannix." }];
  }
  const chave = mostrar === "este" ? loteAtual : mostrar.slice("lote:".length);
  const escolhido = lotes.filter((lote) => lote.chave === chave);
  return escolhido.length ? escolhido : lotes;
}

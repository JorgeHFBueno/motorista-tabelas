import { MenuItem, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import type { LoteComPreFabricados } from "../../obras/ListaLotes";
import ProgressoLotes from "../../obras/ProgressoLotes";
import { lotesParaMostrar, type MostrarLotes } from "../domain/mostrarLotes";
import { carregarObra, carregarPreFabricados } from "../../obras/obrasData";
import type { ObraDetalhe } from "../../obras/obrasDomain";

type Dados = { obra: ObraDetalhe | null; preFabricados: Awaited<ReturnType<typeof carregarPreFabricados>> | null; erroPlannix: boolean };

/**
 * One read of the contract (obras-v2) and one call to plannixPreFabricados per contract, kept for 5 minutes: going
 * back and forth between the tabs, or between LOTEs of the same contract, does not ask the Plannix again.
 */
const VALIDADE_MS = 5 * 60_000;
const cache = new Map<string, { quando: number; dados: Promise<Dados> }>();
function carregar(contratoId: string): Promise<Dados> {
  const guardado = cache.get(contratoId);
  if (guardado && Date.now() - guardado.quando < VALIDADE_MS) return guardado.dados;
  const dados = carregarObra(contratoId).then(async (obra): Promise<Dados> => {
    if (!obra) return { obra: null, preFabricados: null, erroPlannix: false };
    try { return { obra, preFabricados: await carregarPreFabricados(obra), erroPlannix: false }; }
    catch (err) { console.error("Erro ao carregar os pré-fabricados do Plannix", err); return { obra, preFabricados: null, erroPlannix: true }; }
  });
  cache.set(contratoId, { quando: Date.now(), dados });
  dados.catch(() => cache.delete(contratoId));
  return dados;
}

/**
 * LOTEs tab of the LOTE panel (2026-12-02): the production progress from the Plannix of the contract's LOTEs, with
 * "Mostrar" (Este | Geral | Corrido | each LOTE) and the "Porcentagem" filter (ProgressoLotes).
 */
export function LotesDoContrato({ contratoId, loteAtual }: { contratoId: string; loteAtual: string }) {
  const [mostrar, setMostrar] = useState<MostrarLotes>("este");
  const [estado, setEstado] = useState<{ status: "carregando" } | { status: "erro" } | { status: "ok"; dados: Dados }>({ status: "carregando" });
  useEffect(() => {
    let ativo = true;
    setEstado({ status: "carregando" });
    carregar(contratoId)
      .then((dados) => { if (ativo) setEstado({ status: "ok", dados }); })
      .catch((err) => { console.error("Erro ao carregar a obra", err); if (ativo) setEstado({ status: "erro" }); });
    return () => { ativo = false; };
  }, [contratoId]);
  if (estado.status === "carregando") return <p className="co-muted">Carregando os LOTEs e os pré-fabricados do Plannix…</p>;
  if (estado.status === "erro") return <p className="co-muted">Não foi possível carregar a obra. Feche e abra a aba para tentar de novo.</p>;
  const { obra, preFabricados, erroPlannix } = estado.dados;
  if (!obra) return <p className="co-muted">Obra não encontrada.</p>;
  if (!obra.lotes.length) return <p className="co-muted">Sem LOTEs cadastrados.</p>;
  const lotes: LoteComPreFabricados[] = obra.lotes.map((lote) => {
    if (erroPlannix || !preFabricados) return { ...lote, itens: null, aviso: "Não foi possível ler o Plannix. Feche e abra a aba para tentar de novo." };
    const doLote = preFabricados[lote.chave];
    return doLote && "itens" in doLote ? { ...lote, itens: doLote.itens, origem: doLote.origem } : { ...lote, itens: null, aviso: doLote?.aviso };
  });
  const filtro = (
    <TextField select size="small" label="Mostrar" value={mostrar} onChange={(event) => setMostrar(event.target.value as MostrarLotes)} sx={{ minWidth: 200, maxWidth: 260 }}>
      <MenuItem value="este">Este</MenuItem>
      <MenuItem value="geral">Geral</MenuItem>
      <MenuItem value="corrido">Corrido</MenuItem>
      {obra.lotes.map((lote) => <MenuItem key={lote.chave} value={`lote:${lote.chave}`} title={lote.nome} sx={{ whiteSpace: "normal" }}>{lote.nome}</MenuItem>)}
    </TextField>
  );
  return <ProgressoLotes lotes={lotesParaMostrar(lotes, mostrar, loteAtual, obra.nomeObra)} filtro={filtro} />;
}

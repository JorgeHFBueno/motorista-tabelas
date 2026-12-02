import CloseRounded from "@mui/icons-material/CloseRounded";
import { Drawer, IconButton, Tab, Tabs } from "@mui/material";
import { Link } from "react-router-dom";
import type { ContratoCronograma, ObraCronograma } from "../domain/models";
import type { NaoTrabalhado } from "../domain/naoTrabalhados";
import { MestreDetalhe } from "./MestreDetalhe";
import { ObraDetalhe } from "./ObraDetalhe";
import { StatusBadge } from "./StatusBadge";

export type AbaPainelObra = "obra" | "planejamento" | "mestres";
/** Which LOTE the panel shows, on which tab, and (Mestres tab) which mestre and clicked period. */
export type PainelObraEstado = { obraId: string; aba: AbaPainelObra; mestreKey: string | null; localId: string | null };

/**
 * CronoObra: the LOTE panel (2026-12-02), one drawer with the tabs that used to be three panels. **Obra** (click on the
 * LOTE: details and Editar), **Planejamento** (the Mestres column: the mestres' periods, editing) and **Mestres** (a
 * mestre bar: periods, NT, Juntar and where else the mestre is). The contract name above the LOTE opens its page.
 */
export function PainelObra({ estado, obra, contrato, obras, masters, allKeys, readOnly, onChange, onClose, onSave, onSalvarNaoTrabalhados, onJuntar }: {
  estado: PainelObraEstado | null;
  obra: ObraCronograma | null;
  contrato?: ContratoCronograma;
  obras: ObraCronograma[];
  masters: string[];
  allKeys: string[];
  readOnly: boolean;
  onChange: (estado: PainelObraEstado) => void;
  onClose: () => void;
  onSave: (obra: ObraCronograma) => void;
  onSalvarNaoTrabalhados?: (localId: string, naoTrabalhados: NaoTrabalhado[] | undefined) => void;
  onJuntar?: (primeiroId: string, segundoId: string) => void;
}) {
  if (!estado || !obra) return null;
  // Read-only: no Planejamento tab (the Obra tab lists the periods).
  const aba = readOnly && estado.aba === "planejamento" ? "obra" : estado.aba;
  return (
    <Drawer anchor="right" open onClose={onClose} slotProps={{ paper: { className: "co-drawer co-drawer--wide co-painel-obra" } }}>
      <div className="co-drawer-header">
        <div>
          {contrato
            ? <Link className="co-eyebrow co-painel-contrato" to={`/engenharia/obras/${encodeURIComponent(contrato.id)}`} title="Abrir a página da obra">{contrato.nome}</Link>
            : <span className="co-eyebrow">Detalhe da obra</span>}
          <h2>{obra.nomeObra}</h2>
          <StatusBadge status={obra.status} />
        </div>
        <IconButton onClick={onClose} aria-label="Fechar detalhes"><CloseRounded /></IconButton>
      </div>
      <Tabs className="co-painel-abas" value={aba} onChange={(_, valor: AbaPainelObra) => onChange({ ...estado, aba: valor })} variant="fullWidth">
        <Tab value="obra" label="Obra" />
        {!readOnly && <Tab value="planejamento" label="Planejamento" />}
        <Tab value="mestres" label="Mestres" />
      </Tabs>
      <div className="co-drawer-body">
        {aba === "obra" && <ObraDetalhe key="obra" obra={obra} masters={masters} readOnly={readOnly} onClose={onClose} onSave={onSave} />}
        {aba === "planejamento" && <ObraDetalhe key="planejamento" obra={obra} masters={masters} mastersOnly onClose={onClose} onSave={onSave} />}
        {aba === "mestres" && (
          <MestreDetalhe obra={obra} obras={obras} masterKey={estado.mestreKey} selectedLocalId={estado.localId} allKeys={allKeys}
            onSelecionarMestre={(key) => onChange({ ...estado, mestreKey: key, localId: null })}
            onSalvarNaoTrabalhados={onSalvarNaoTrabalhados} onJuntar={onJuntar} />
        )}
      </div>
    </Drawer>
  );
}

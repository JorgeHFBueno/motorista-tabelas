import CloseRounded from "@mui/icons-material/CloseRounded";
import { Drawer, IconButton, Tab, Tabs } from "@mui/material";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { itemDoContratoNoFriday, linkDoContratoNoFriday } from "../data/itemNoFriday";
import type { ContratoCronograma, ObraCronograma } from "../domain/models";
import type { NaoTrabalhado } from "../domain/naoTrabalhados";
import { SaldoContrato } from "./ContractBalanceModal";
import { LotesDoContrato } from "./LotesDoContrato";
import type { UltimaAlteracao } from "../domain/ultimaAlteracao";
import { MestreDetalhe } from "./MestreDetalhe";
import { ObraDetalhe } from "./ObraDetalhe";
import { StatusBadge } from "./StatusBadge";

export type AbaPainelObra = "obra" | "planejamento" | "mestres" | "lotes" | "saldo";
/** Which LOTE the panel shows, on which tab, and (Mestres tab) which mestre and clicked period. */
export type PainelObraEstado = { obraId: string; aba: AbaPainelObra; mestreKey: string | null; localId: string | null };

/**
 * CronoObra: the LOTE panel (2026-12-02), one drawer with the tabs that used to be three panels. **Obra** (details and
 * Editar; the click on the LOTE opens **LOTEs** since 2026-12-02), **Planejamento** (the Mestres column: the mestres' periods, editing) and **Mestres** (a
 * mestre bar: periods, NT, Juntar and where else the mestre is). The contract name above the LOTE opens its page.
 * Since 2026-12-02 also **LOTEs** (the "Todos" of the work page: every LOTE of the contract with the Plannix progress
 * and "Porcentagem") and **Saldo** (the old $ of the hover menu; `verSaldo`, for now adm2 only). Tab order (2026-12-02):
 * LOTEs | Planejamento | Mestres | Saldo | Obra. The Obra tab has **Friday** (`veFriday`): the contract row in the
 * GESTÃO DE OBRAS board, centered and highlighted.
 */
export function PainelObra({ estado, obra, contrato, obras, masters, allKeys, readOnly, verSaldo, veFriday, onChange, onClose, onSave, onSalvarNaoTrabalhados, onJuntar, ultimasAlteracoes }: {
  estado: PainelObraEstado | null;
  obra: ObraCronograma | null;
  contrato?: ContratoCronograma;
  obras: ObraCronograma[];
  masters: string[];
  allKeys: string[];
  readOnly: boolean;
  /** Saldo tab (contract balance): adm2 only, for now. */
  verSaldo: boolean;
  /** Friday button (the user enters the Friday). */
  veFriday: boolean;
  onChange: (estado: PainelObraEstado) => void;
  onClose: () => void;
  onSave: (obra: ObraCronograma) => void;
  onSalvarNaoTrabalhados?: (localId: string, naoTrabalhados: NaoTrabalhado[] | undefined) => void;
  onJuntar?: (primeiroId: string, segundoId: string) => void;
  /** Last editor of each allocation (by localId), for the Mestres tab. */
  ultimasAlteracoes?: ReadonlyMap<string, UltimaAlteracao>;
}) {
  const navigate = useNavigate();
  const [abrindoFriday, setAbrindoFriday] = useState(false);
  if (!estado || !obra) return null;
  const contratoId = obra.contratoId;
  const abrirNoFriday = contratoId && veFriday ? () => {
    setAbrindoFriday(true);
    void itemDoContratoNoFriday(contratoId)
      .catch((err) => { console.error("Erro ao procurar o contrato no Friday", err); return null; })
      .then((itemId) => navigate(linkDoContratoNoFriday(itemId)))
      .finally(() => setAbrindoFriday(false));
  } : undefined;
  // Read-only: no Planejamento tab (the Obra tab lists the periods); without the credential, no Saldo tab.
  const aba = (readOnly && estado.aba === "planejamento") || (!verSaldo && estado.aba === "saldo") ? "obra" : estado.aba;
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
        <Tab value="lotes" label="LOTEs" />
        {!readOnly && <Tab value="planejamento" label="Planejamento" />}
        <Tab value="mestres" label="Mestres" />
        {verSaldo && <Tab value="saldo" label="Saldo" />}
        <Tab value="obra" label="Obra" />
      </Tabs>
      <div className="co-drawer-body">
        {aba === "obra" && <ObraDetalhe key="obra" obra={obra} masters={masters} readOnly={readOnly} onClose={onClose} onSave={onSave} onFriday={abrirNoFriday} abrindoFriday={abrindoFriday} />}
        {aba === "planejamento" && <ObraDetalhe key="planejamento" obra={obra} masters={masters} mastersOnly onClose={onClose} onSave={onSave} />}
        {aba === "mestres" && (
          <MestreDetalhe obra={obra} obras={obras} masterKey={estado.mestreKey} selectedLocalId={estado.localId} allKeys={allKeys}
            onSelecionarMestre={(key) => onChange({ ...estado, mestreKey: key, localId: null })}
            onSalvarNaoTrabalhados={onSalvarNaoTrabalhados} onJuntar={onJuntar} ultimasAlteracoes={ultimasAlteracoes} />
        )}
        {aba === "lotes" && (obra.contratoId ? <LotesDoContrato contratoId={obra.contratoId} loteAtual={obra.id} /> : <p className="co-muted">LOTE sem contrato.</p>)}
        {aba === "saldo" && (contrato ? <div className="co-painel-saldo"><SaldoContrato idObra={contrato.idObra} subcentroErp={contrato.subcentroErp} /></div> : <p className="co-muted">LOTE sem contrato.</p>)}
      </div>
    </Drawer>
  );
}

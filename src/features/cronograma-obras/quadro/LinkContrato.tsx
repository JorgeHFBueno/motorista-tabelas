import { Link } from "react-router-dom";
import type { ContratoCronograma } from "../domain/models";

/**
 * The contract name in the grids (under the LOTE, or the contract row in the Contratos view): opens the work page
 * /engenharia/obras/:id (2026-12-02; before, the contract details panel, which stays in the ⋮ of the hover menu).
 */
export function LinkContrato({ contrato, titulo = false, rotulo }: { contrato: ContratoCronograma | undefined; titulo?: boolean; rotulo?: string }) {
  const classe = `qg-contrato ${titulo ? "qg-contrato--titulo" : ""}`;
  if (!contrato) return <span className={classe}>{rotulo ?? "—"}</span>;
  return (
    <Link className={classe} to={`/engenharia/obras/${encodeURIComponent(contrato.id)}`} title={`${contrato.nome}\nAbrir a página da obra`} onClick={(e) => e.stopPropagation()}>
      {contrato.nome}
    </Link>
  );
}

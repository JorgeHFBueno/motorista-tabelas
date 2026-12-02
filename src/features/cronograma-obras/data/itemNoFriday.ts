import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../../../firebase";
import { FRIDAY_QUADRO_OBRAS } from "../../prazos-contratuais/data/prazosSchema";

/**
 * The contract's item in the GESTÃO DE OBRAS board of the Friday (`friday-itens.vinculo.id` = obras-v2 id, without
 * `vinculo.sub`, which marks the LOTEs). A few reads (the contract item and its LOTEs); null when there is none.
 */
export async function itemDoContratoNoFriday(contratoId: string): Promise<number | null> {
  const itens = await getDocs(query(collection(db, "friday-itens"), where("quadro_id", "==", FRIDAY_QUADRO_OBRAS), where("vinculo.id", "==", contratoId)));
  const item = itens.docs.map((doc) => doc.data()).find((dados) => dados.vinculo?.sub == null && dados.excluido_em == null);
  return item ? Number(item.id) : null;
}

/** Board link that centers and highlights the item's row (?destaque=, QuadroPage of the Friday); without the item, the board. */
export const linkDoContratoNoFriday = (itemId: number | null) => `/friday/quadros/${FRIDAY_QUADRO_OBRAS}${itemId != null ? `?destaque=${itemId}` : ""}`;

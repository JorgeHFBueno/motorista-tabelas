/** Activity as the WEB shows it: read only from the V2 contract (01_FIRESTORE/COLECOES/atividades.md). */
export type AtividadeV2 = {
  id: string;
  data?: unknown;
  /** `uso_maquina` (2026-12-09): uso de uma máquina, aberto até a parada (atividades.md, "Uso de máquina"). */
  tipo?: 'saida' | 'chegada' | 'uso_maquina';
  /** True for any document outside the V2 contract: shown flagged, never interpreted. */
  foraDoContrato?: boolean;
  motorista?: string;
  motoristaUid?: string | null;
  autor?: string;
  placa?: string;
  veiculoNome?: string;
  /** veiculos-v2 ID (`item_frota_id`); named `veiculoId` for the fleet analytics. */
  veiculoId?: string | null;
  destino?: string;
  obra?: string;
  /** obras-v2 ID (`id_obra`); named `obraId` for the fleet analytics. */
  obraId?: string | null;
  motivo?: string;
  km?: number | null;
  /** `rastreador`: gravado pela Function do rastreador (campo `origem`); os demais vieram do App ou da WEB. */
  origem?: 'app' | 'rastreador';
  /** Viagem de atividades-rastreador da Saída/Chegada gravada pelo rastreador ou completada (campo `rastreadorViagemId`). */
  rastreadorViagemId?: string | null;
  /** Uso de máquina: horímetro do início e da parada (inteiros), se ainda está em uso, quando e por quem parou. */
  horimetro?: number | null;
  horimetroFinal?: number | null;
  emUso?: boolean;
  paradaEm?: unknown;
  paradaPor?: string;
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const map = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function normalizarAtividade(raw: Record<string, unknown>, id: string): AtividadeV2 {
  if (raw.schemaVersion !== 2 || (raw.tipo !== 'saida' && raw.tipo !== 'chegada' && raw.tipo !== 'uso_maquina')) {
    return { id, data: raw.data, foraDoContrato: true, motivo: 'Fora do contrato V2' };
  }
  const motorista = map(raw.motorista);
  const item = map(raw.item_frota_snapshot);
  const obra = map(raw.id_obra_snap);
  return {
    id, data: raw.data, tipo: raw.tipo,
    motorista: text(motorista.nome), motoristaUid: text(motorista.uid) || null, autor: text(map(raw.criadoPor).nome),
    placa: text(item.identificador), veiculoNome: text(item.nome), veiculoId: text(raw.item_frota_id) || null,
    destino: text(raw.destino), obra: text(obra.nomeObra), obraId: text(raw.id_obra) || null,
    motivo: text(raw.motivo), km: typeof raw.km === 'number' && Number.isFinite(raw.km) ? raw.km : null,
    origem: raw.origem === 'rastreador' ? 'rastreador' : 'app',
    rastreadorViagemId: text(raw.rastreadorViagemId) || null,
    ...(raw.tipo === 'uso_maquina' ? usoMaquina(raw) : {}),
  };
}

const inteiro = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);

function usoMaquina(raw: Record<string, unknown>): Partial<AtividadeV2> {
  const parada = map(raw.parada);
  return {
    horimetro: inteiro(raw.horimetro),
    horimetroFinal: inteiro(parada.horimetro),
    emUso: raw.emUso === true,
    paradaEm: parada.data ?? null,
    paradaPor: text(map(parada.por).nome),
  };
}

/** Rótulo do tipo para as telas. */
export function rotuloTipoAtividade(a: Pick<AtividadeV2, 'tipo' | 'foraDoContrato'>): string {
  if (a.foraDoContrato) return 'Fora do contrato';
  return a.tipo === 'saida' ? 'Saída' : a.tipo === 'chegada' ? 'Chegada' : 'Uso de máquina';
}

/** Horímetro do uso de máquina: "8.700 → 8.712 h", ou "8.700 h · em uso". */
export function textoHorimetroUso(a: Pick<AtividadeV2, 'horimetro' | 'horimetroFinal' | 'emUso'>): string {
  const n = (v: number) => v.toLocaleString('pt-BR');
  if (a.horimetro == null) return '—';
  if (a.emUso || a.horimetroFinal == null) return `${n(a.horimetro)} h · em uso`;
  return `${n(a.horimetro)} → ${n(a.horimetroFinal)} h`;
}

// Assinatura depois (2026-12-16, decisão do responsável): um checklist concluído com "motorista ausente" pode receber a
// assinatura do motorista até 48 h depois da conclusão, pelo histórico de quem o fez. A assinatura passa a 'assinada'
// e guarda a ausência (motivo e hora), para se saber por que demorou. As Rules conferem o mesmo (firestore.rules,
// validChecklistV2AssinaturaDepois). The Manuscript, 01_FIRESTORE/COLECOES/checklists-v2.md.

export const PRAZO_ASSINATURA_DEPOIS_MS = 48 * 60 * 60 * 1000;

/** Até quando o checklist concluído em `concluidoEm` pode receber a assinatura. */
export const prazoAssinaturaDepois = (concluidoEm: Date) => new Date(concluidoEm.getTime() + PRAZO_ASSINATURA_DEPOIS_MS);

/** Concluído com "motorista ausente" e ainda dentro das 48 h. */
export function podeAssinarDepois(c: { assinaturaStatus: string | null; concluidoEm: Date | null }, agora: Date): boolean {
  return c.assinaturaStatus === 'ausente' && c.concluidoEm != null && agora < prazoAssinaturaDepois(c.concluidoEm);
}

/** Caminho da assinatura no Storage, o mesmo da assinatura feita na conclusão. */
export const caminhoAssinaturaDepois = (checklistId: string) => `checklists-v2/${checklistId}/assinatura_1.jpg`;

/**
 * A nova `assinatura` do documento. `ausencia` vem do documento como está (motivo e a hora gravada, sem converter, para
 * as Rules a reconhecerem); `servidor` é o `serverTimestamp()` (as Rules exigem a hora do servidor).
 */
export function assinaturaDepois(dados: {
  checklistId: string;
  ausencia: { motivo: unknown; em: unknown };
  desenho: { bytes: number; largura: number; altura: number };
  colhidaPor: { uid: string; nome: string };
  servidor: unknown;
}): Record<string, unknown> {
  const { checklistId, ausencia, desenho, colhidaPor, servidor } = dados;
  return {
    status: 'assinada',
    path: caminhoAssinaturaDepois(checklistId),
    em: servidor,
    bytes: desenho.bytes,
    largura: desenho.largura,
    altura: desenho.altura,
    ausencia: { motivo: ausencia.motivo, em: ausencia.em },
    colhidaPor: { uid: colhidaPor.uid, nome: colhidaPor.nome },
  };
}

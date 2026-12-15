// Aviso de máquina do robô desligada (Central dos robôs, /automacoes; pedido do responsável, 2026-12-14). Todo outro aviso
// nasce do vigia, que roda na máquina do robô: se ela desligar, ou se ele parar, ninguém ficaria sabendo. Esta Function
// confere de fora, a cada 15 minutos no horário do vigia, a hora da última volta; passou de 15 minutos, avisa uma vez por
// queda no sino de quem vê a Central. Regras: automacoesApiDominio.ts (vigiaParaAvisar).
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.
import { onSchedule } from 'firebase-functions/v2/scheduler';
import * as logger from 'firebase-functions/logger';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { comGrupo } from './avisosGrupo.js';
import { quemEditaACentral } from './automacoesApi.js';
import { avisoDoVigia, vigiaParaAvisar } from './automacoesApiDominio.js';

/** Confere e, se for o caso, avisa. Devolve a última volta avisada, ou null. */
export async function conferirVigia(agora = new Date()): Promise<Date | null> {
  const estado = db.collection('automacoes').doc('estado');
  const ultimaVolta = vigiaParaAvisar((await estado.get()).data(), agora);
  if (!ultimaVolta) return null;
  const uids = await quemEditaACentral();
  const { id, aviso } = avisoDoVigia(ultimaVolta);
  // Num lote só: ou todos recebem e a queda fica marcada, ou a próxima conferência tenta de novo.
  const lote = db.batch();
  for (const uid of uids) lote.set(db.collection('avisos').doc(uid).collection('itens').doc(id), { ...comGrupo(aviso, id, uids), criadoEm: FieldValue.serverTimestamp() });
  lote.update(estado, { vigiaAvisadaVolta: Timestamp.fromDate(ultimaVolta) });
  await lote.commit();
  logger.warn('automacoes-vigia: sem sinal', { ultimaVolta: ultimaVolta.toISOString(), destinatarios: uids.length });
  return ultimaVolta;
}

export const automacoesVigia = onSchedule(
  { schedule: '*/15 7-18 * * 1-5', timeZone: 'America/Sao_Paulo', region: 'southamerica-east1', maxInstances: 1 },
  async () => { await conferirVigia(); },
);

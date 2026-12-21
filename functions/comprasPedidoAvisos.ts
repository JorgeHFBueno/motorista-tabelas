// Pedidos de compra (WEB /compras/pedidos): avisos no sino quando um pedido nasce (para quem edita a área Compras,
// menos quem pediu) e quando o status dele muda (para quem pediu, menos quando foi ele que mudou). 2026-12-21.
// Leituras: no pedido novo, uma consulta a funcionarios com areas.compras == 'editar'; na mudança de status, nenhuma.
// Regras: comprasPedidoAvisosDominio.ts. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/avisos.md e compras-pedidos.md.
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import * as logger from 'firebase-functions/logger';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { comGrupo } from './avisosGrupo.js';
import {
  avisoPedidoNovo, avisoStatus, destinatarioStatus, destinatariosPedidoNovo, idAvisoPedidoNovo, idAvisoStatus, mudouStatus,
} from './comprasPedidoAvisosDominio.js';

const jaExiste = (e: unknown) => {
  const err = e as { code?: unknown; message?: unknown };
  return err?.code === 6 || err?.code === 'already-exists' || /ALREADY_EXISTS/i.test(String(err?.message ?? ''));
};

const gravar = (uid: string, id: string, aviso: Record<string, unknown>) =>
  db.collection('avisos').doc(uid).collection('itens').doc(id)
    .create({ ...aviso, criadoEm: FieldValue.serverTimestamp() })
    .then(() => true, e => { if (jaExiste(e)) return false; throw e; });

export const comprasPedidoAvisos = onDocumentWritten(
  { document: 'compras-pedidos/{pedidoId}', region: 'southamerica-east1' },
  async event => {
    const antes = event.data?.before.data();
    const depois = event.data?.after.data();
    if (!depois) return;
    const id = event.params.pedidoId;
    if (!antes) {
      const snap = await db.collection('funcionarios').where('areas.compras', '==', 'editar').get();
      const uids = destinatariosPedidoNovo(snap.docs.map(d => ({ id: d.id, data: d.data() })), depois);
      if (!uids.length) return;
      // Grupo do acontecimento (reações): quem pediu e quem recebeu.
      const aviso = comGrupo(avisoPedidoNovo(id, depois), `pedido_compra_novo:${id}`, [depois.solicitante?.id, ...uids]);
      const gravados = await Promise.all(uids.map(uid => gravar(uid, idAvisoPedidoNovo(id, uid), aviso)));
      logger.info('comprasPedidoAvisos: pedido novo', { pedido: id, destinatarios: uids.length, novos: gravados.filter(Boolean).length });
      return;
    }
    if (!mudouStatus(antes, depois)) return;
    const uid = destinatarioStatus(depois);
    if (!uid) return;
    const aviso = comGrupo(avisoStatus(id, depois), `pedido_compra_status:${event.id}`, [uid]);
    const novo = await gravar(uid, idAvisoStatus(event.id, uid), aviso);
    logger.info('comprasPedidoAvisos: status', { pedido: id, status: depois.status, novo });
  },
);

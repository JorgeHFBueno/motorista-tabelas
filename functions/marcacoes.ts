// Marcação por página (piloto de 2026-12-08): no painel de Avisos, "Marcar alguém nesta página". marcacaoPessoas lista
// quem pode ser marcado (a tela de quem não lê funcionarios não monta a lista); marcacaoCriar grava a marcação
// (marcacoes/{id}) e o aviso de cada marcado (avisos/{uid}/itens), num lote só; o push sai pela avisosPush. A abertura
// (abertoEm) é gravada pela tela de quem foi marcado, pelas Rules. Regras: marcacoesDominio.ts.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md, avisos.md e 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { comGrupo } from './avisosGrupo.js';
import { avisoDeMarcacao, idAvisoMarcacao, lerPedido, nomeDe, usaWeb } from './marcacoesDominio.js';

const REGIAO = 'southamerica-east1';

async function quemMarca(uid: string | undefined) {
  if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
  const eu = (await db.collection('funcionarios').doc(uid).get()).data();
  if (!usaWeb(eu)) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  return { uid, nome: nomeDe(eu, uid) };
}

/** Quem usa a WEB (ativo, com adm2 ou alguma área), menos quem pede, por nome: só uid e nome. */
export const marcacaoPessoas = onCall({ region: REGIAO }, async req => {
  const eu = await quemMarca(req.auth?.uid);
  const snap = await db.collection('funcionarios').where('ativo', '==', true).get();
  return snap.docs
    .filter(d => d.id !== eu.uid && usaWeb(d.data()))
    .map(d => ({ uid: d.id, nome: nomeDe(d.data(), d.id) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
});

/** { para: uid[], rota, titulo, campo?, mensagem }: grava a marcação e avisa quem usa a WEB entre os marcados. */
export const marcacaoCriar = onCall({ region: REGIAO }, async req => {
  const eu = await quemMarca(req.auth?.uid);
  const pedido = lerPedido(req.data, eu.uid);
  if (typeof pedido === 'string') throw new HttpsError('invalid-argument', pedido);

  const snaps = await db.getAll(...pedido.para.map(u => db.collection('funcionarios').doc(u)));
  const para = snaps.filter(s => usaWeb(s.data())).map(s => s.id);
  if (!para.length) throw new HttpsError('failed-precondition', 'Nenhuma das pessoas usa a WEB.');

  const ref = db.collection('marcacoes').doc();
  const lote = db.batch();
  lote.create(ref, {
    schemaVersion: 1, deUid: eu.uid, deNome: eu.nome, para,
    rota: pedido.rota, titulo: pedido.titulo, campo: pedido.campo, mensagem: pedido.mensagem,
    criadoEm: FieldValue.serverTimestamp(), abertoEm: {},
  });
  // Grupo do acontecimento (reações): quem marcou e quem foi marcado.
  const aviso = comGrupo(avisoDeMarcacao({ marcacaoId: ref.id, pedido: { ...pedido, para }, deUid: eu.uid, deNome: eu.nome }), `marcacao:${ref.id}`, [eu.uid, ...para]);
  for (const u of para) {
    lote.create(db.collection('avisos').doc(u).collection('itens').doc(idAvisoMarcacao(ref.id, u)), { ...aviso, criadoEm: FieldValue.serverTimestamp() });
  }
  await lote.commit();
  logger.info('marcacaoCriar: marcação gravada', { marcacao: ref.id, pedidos: pedido.para.length, avisados: para.length });
  return { id: ref.id, avisados: para.length, ignorados: pedido.para.length - para.length };
});

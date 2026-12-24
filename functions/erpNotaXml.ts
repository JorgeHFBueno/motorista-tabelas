import { FieldValue } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { temCredencial } from './credenciais.js';
import { decifrar, estaCifrado, lerChave } from './erpCifra.js';
import { db } from './firebaseAdmin.js';

// O XML de uma nota recebida da SEFAZ (erp-notas-destinadas; 2026-12-24). Está cifrado porque pode ter CPF e endereço de pessoa física: só o
// adm2 abre, e fica em erp-historico quem abriu e quando, sem o conteúdo. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.
type AnyRecord = Record<string, unknown>;

export interface ErpNotaXmlStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  lerNota(chave: string): Promise<AnyRecord | null>;
  gravarHistorico(registro: AnyRecord): Promise<void>;
  decifrar(texto: string): unknown;
}

export function createErpNotaXmlService(store: ErpNotaXmlStore) {
  return async (uid: string | undefined, data: unknown): Promise<{ xml: string }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!temCredencial(await store.getEmployee(uid), 'adm2')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const { chave } = (data ?? {}) as AnyRecord;
    if (typeof chave !== 'string' || !/^\d{44}$/.test(chave)) throw new HttpsError('invalid-argument', 'Informe a chave de acesso, com 44 números.');
    const nota = await store.lerNota(chave);
    if (!nota) throw new HttpsError('not-found', 'Não existe nota recebida com esta chave.');
    const xml = estaCifrado(nota.xmlCifrado) ? store.decifrar(nota.xmlCifrado) : null;
    if (typeof xml !== 'string' || !xml) throw new HttpsError('failed-precondition', 'Esta nota veio sem o XML.');
    await store.gravarHistorico({ uid, colecao: 'erp-notas-destinadas', codigo: chave, acao: 'visualizacao', campo: 'xml' });
    return { xml };
  };
}

const chaveDados = defineSecret('ERP_CHAVE_DADOS');

const service = createErpNotaXmlService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async lerNota(chave) {
    const s = await db.collection('erp-notas-destinadas').doc(chave).get();
    return s.exists ? (s.data() as AnyRecord) : null;
  },
  async gravarHistorico(registro) { await db.collection('erp-historico').add({ ...registro, quando: FieldValue.serverTimestamp() }); },
  decifrar: (texto) => decifrar(texto, lerChave(chaveDados.value())),
});

export const erpNotaXml = onCall({ region: 'southamerica-east1', secrets: [chaveDados] }, (request) => service(request.auth?.uid, request.data));

import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { veArea } from './credenciais.js';
import { QUADRO_CURRICULOS, pessoasDoQuadro, type PessoaFriday } from './logisticaPessoas.js';

// Sugestões do "Em uso por" das manutenções do Almoxarifado (WEB /almoxarifado/manutencoes, 2026-12-03): os nomes dos
// itens ativos do quadro Banco de Currículos do Friday, que o almoxarifado não lê pelas Rules. Devolve só id e nome; o
// resto do quadro continua fechado. Contrato: The Manuscript, 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md e
// 03_APLICACAO_WEB/19_ALMOXARIFADO.md.
type AnyRecord = Record<string, any>;

export interface AlmoxarifadoPessoasStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  itensDoQuadro(quadroId: number): Promise<AnyRecord[]>;
}

export function createAlmoxarifadoPessoasService(store: AlmoxarifadoPessoasStore) {
  return async (uid: string | undefined): Promise<{ pessoas: PessoaFriday[] }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!veArea(await store.getEmployee(uid), 'almoxarifado')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return { pessoas: pessoasDoQuadro(await store.itensDoQuadro(QUADRO_CURRICULOS)) };
  };
}

const service = createAlmoxarifadoPessoasService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async itensDoQuadro(quadroId) {
    const snapshot = await db.collection('friday-itens').where('quadro_id', '==', quadroId).get();
    return snapshot.docs.map((doc) => doc.data());
  },
});

export const almoxarifadoPessoasFriday = onCall({ region: 'southamerica-east1' }, (request) => service(request.auth?.uid));

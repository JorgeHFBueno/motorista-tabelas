import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { veArea } from './credenciais.js';
import { QUADRO_CURRICULOS, pessoasDoQuadro, type PessoaFriday } from './logisticaPessoas.js';

// Pessoas do Almoxarifado tiradas de quadros do Friday, que o almoxarifado não lê pelas Rules. Devolve só id e nome dos
// itens ativos; o resto do quadro continua fechado. Contrato: The Manuscript, 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md
// e 03_APLICACAO_WEB/19_ALMOXARIFADO.md.
// - sem `lista` (2026-12-03): sugestões do "Em uso por" das manutenções, do quadro Banco de Currículos;
// - `lista: 'movimentacao'` (2026-12-11): a lista de pessoas da Movimentação, do quadro "Banco de Currículos - RH Ledur
//   (cópia)", por pedido do responsável ("por agora").
type AnyRecord = Record<string, any>;

export const QUADRO_MOVIMENTACAO = 1795723508145527;
const QUADROS = { manutencoes: QUADRO_CURRICULOS, movimentacao: QUADRO_MOVIMENTACAO } as const;

/**
 * Quanto a lista de cada quadro vale na memória da instância (2026-12-11): a Movimentação fica aberta o dia todo no
 * almoxarifado e o quadro tem uns 200 itens; com o cache, só a primeira chamada da janela lê. Item novo no quadro aparece
 * em até 10 minutos. A credencial de quem chama é conferida em toda chamada.
 */
export const CACHE_PESSOAS_MS = 10 * 60 * 1000;

export interface AlmoxarifadoPessoasStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  itensDoQuadro(quadroId: number): Promise<AnyRecord[]>;
}

export function createAlmoxarifadoPessoasService(store: AlmoxarifadoPessoasStore, agora: () => number = Date.now) {
  const cache = new Map<number, { ate: number; pessoas: Promise<PessoaFriday[]> }>();
  return async (uid: string | undefined, data?: unknown): Promise<{ pessoas: PessoaFriday[] }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const lista = (data as AnyRecord | null | undefined)?.lista ?? 'manutencoes';
    if (lista !== 'manutencoes' && lista !== 'movimentacao') throw new HttpsError('invalid-argument', 'Lista desconhecida.');
    if (!veArea(await store.getEmployee(uid), 'almoxarifado')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const quadro = QUADROS[lista as keyof typeof QUADROS];
    let atual = cache.get(quadro);
    if (!atual || atual.ate <= agora()) {
      const pessoas = store.itensDoQuadro(quadro).then((itens) => pessoasDoQuadro(itens));
      atual = { ate: agora() + CACHE_PESSOAS_MS, pessoas };
      cache.set(quadro, atual);
      pessoas.catch(() => { if (cache.get(quadro) === atual) cache.delete(quadro); });
    }
    return { pessoas: await atual.pessoas };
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

export const almoxarifadoPessoasFriday = onCall({ region: 'southamerica-east1' }, (request) => service(request.auth?.uid, request.data));

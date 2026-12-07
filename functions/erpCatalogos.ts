import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { temCredencial } from './credenciais.js';

// Gravação dos catálogos do ERP (erp-catalogos/{catálogo}, um cadastro pequeno inteiro por documento), pela ficha de
// /erp/cad/:cadastro. O cliente não grava a coleção (Rules): esta Function confere adm2 (no começo só adm2 usa o ERP) e o item,
// e grava na transação, sem repetir a chave. Excluir não existe ainda: a Unidade em uso pelos produtos não pode sumir, e o uso
// só pode ser conferido quando Produtos estiver no ERP. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e
// 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

/** `parecida`: a chave repetida é conferida sem acento, espaço e pontuação (marca "NOBRE-TINTAS" = "NOBRE TINTAS"). */
type DefCatalogo = { chave: string; rotulo: string; parecida?: true; campos: Record<string, { obrigatorio?: true; max: number; padrao?: RegExp }> };
/** Os catálogos que já estão no ERP de verdade, com os campos de cada item (texto em maiúsculas, como no Elevor). */
export const CATALOGOS: Record<string, DefCatalogo> = {
  unidades: { chave: 'sigla', rotulo: 'sigla', campos: { sigla: { obrigatorio: true, max: 6, padrao: /^[A-Z0-9]+$/ }, descricao: { max: 60 } } },
  // Marcas (2026-12-07): só o nome, que é a chave; os produtos guardam o nome.
  marcas: { chave: 'descricao', rotulo: 'a marca', parecida: true, campos: { descricao: { obrigatorio: true, max: 80 } } },
};

const semSinais = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '');

/** Confere e normaliza o item (espaços fora, maiúsculas); devolve o item ou a mensagem do problema. */
export function conferirItem(def: DefCatalogo, entrada: unknown): Item | string {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return 'Item inválido.';
  const bruto = entrada as AnyRecord;
  if (Object.keys(bruto).some((k) => !(k in def.campos))) return 'Campo desconhecido no item.';
  const item: Item = {};
  for (const [campo, regra] of Object.entries(def.campos)) {
    const valor = bruto[campo] ?? '';
    if (typeof valor !== 'string') return `${campo}: texto.`;
    const limpo = valor.trim().replace(/\s+/g, ' ').toUpperCase();
    if (regra.obrigatorio && !limpo) return `Informe ${campo}.`;
    if (limpo.length > regra.max) return `${campo}: até ${regra.max} letras.`;
    if (limpo && regra.padrao && !regra.padrao.test(limpo)) return `${campo}: só letras e números, sem espaço.`;
    item[campo] = limpo;
  }
  return item;
}

export interface ErpCatalogosStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  /** Lê os itens do catálogo e grava a lista nova na mesma transação. */
  atualizar(catalogo: string, uid: string, mudar: (itens: Item[]) => Item[]): Promise<void>;
}

export function createErpCatalogosService(store: ErpCatalogosStore) {
  return async (uid: string | undefined, data: unknown): Promise<{ item: Item }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!temCredencial(await store.getEmployee(uid), 'adm2')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const { catalogo, novo, item: entrada } = (data ?? {}) as AnyRecord;
    const def = typeof catalogo === 'string' && Object.prototype.hasOwnProperty.call(CATALOGOS, catalogo) ? CATALOGOS[catalogo] : null;
    if (!def) throw new HttpsError('invalid-argument', 'Catálogo desconhecido.');
    if (typeof novo !== 'boolean') throw new HttpsError('invalid-argument', 'Informe se o item é novo.');
    const item = conferirItem(def, entrada);
    if (typeof item === 'string') throw new HttpsError('invalid-argument', item);
    const chave = item[def.chave];
    const comparavel = (v: string) => (def.parecida ? semSinais(v) : v);
    await store.atualizar(catalogo as string, uid, (itens) => {
      const igual = itens.find((i) => i[def.chave] === chave);
      const parecida = def.parecida ? itens.find((i) => comparavel(i[def.chave]) === comparavel(chave)) : igual;
      if (novo && parecida && !igual) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${parecida[def.chave]}.`);
      const existe = Boolean(igual);
      if (novo && existe) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${chave}.`);
      if (!novo && !existe) throw new HttpsError('not-found', `Não existe ${def.rotulo} ${chave}.`);
      const lista = novo ? [...itens, item] : itens.map((i) => (i[def.chave] === chave ? item : i));
      return lista.sort((a, b) => a[def.chave].localeCompare(b[def.chave], 'pt-BR'));
    });
    return { item };
  };
}

const service = createErpCatalogosService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async atualizar(catalogo, uid, mudar) {
    const ref = db.collection('erp-catalogos').doc(catalogo);
    await db.runTransaction(async (t) => {
      const atual = await t.get(ref);
      const itens = Array.isArray(atual.get('itens')) ? (atual.get('itens') as Item[]) : [];
      t.set(ref, { itens: mudar(itens), atualizadoPor: uid, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
    });
  },
});

export const erpCatalogoGravar = onCall({ region: 'southamerica-east1' }, (request) => service(request.auth?.uid, request.data));

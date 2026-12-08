import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { temCredencial } from './credenciais.js';

// Gravação dos catálogos do ERP (erp-catalogos/{catálogo}, um cadastro pequeno inteiro por documento), pela ficha de
// /erp/cad/:cadastro. O cliente não grava a coleção (Rules): esta Function confere adm2 (no começo só adm2 usa o ERP) e o item,
// e grava na transação, sem repetir a chave. Excluir não existe ainda: o item em uso pelos produtos não pode sumir, e o uso
// só pode ser conferido quando Produtos estiver no ERP. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e
// 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

/**
 * `gerada`: a chave é um número que a Function dá ao item novo (o seguinte ao maior). `parecida`: o nome repetido é conferido sem
 * acento, espaço e pontuação (marca "NOBRE-TINTAS" = "NOBRE TINTAS"), só entre os itens com o mesmo valor em `entre` (os grupos
 * irmãos), quando há. `naLista`: conferência com os outros itens (o pai do grupo).
 */
type DefCatalogo = {
  chave: string; rotulo: string; gerada?: true; parecida?: { campo: string; entre?: string };
  /**
   * `invalido`: o que o campo aceita, na mensagem quando foge do `padrao`. `comoVeio`: sem passar para maiúsculas (nome de cidade).
   * `digitos`: guarda só os números (CEP). `decimal`: aceita a vírgula e guarda com ponto (alíquota).
   */
  campos: Record<string, { obrigatorio?: true; max: number; padrao?: RegExp; invalido?: string; comoVeio?: true; digitos?: true; decimal?: true }>;
  naLista?: (item: Item, itens: Item[]) => string;
};

/** O pai do grupo existe e o grupo não fica pai de si mesmo (nem por um neto). */
function conferirPai(item: Item, itens: Item[]): string {
  if (!item.pai) return '';
  const pais = new Map(itens.map((i) => [i.codigo, i.pai]));
  if (!pais.has(item.pai)) return `Não existe o grupo pai ${item.pai}.`;
  pais.set(item.codigo, item.pai);
  for (let p: string | undefined = item.pai, passos = 0; p; p = pais.get(p)) {
    if (p === item.codigo || ++passos > pais.size) return 'O grupo não pode ficar dentro dele mesmo.';
  }
  return '';
}

/** Os catálogos que já estão no ERP de verdade, com os campos de cada item (texto em maiúsculas, como no Elevor). */
export const CATALOGOS: Record<string, DefCatalogo> = {
  unidades: { chave: 'sigla', rotulo: 'sigla', campos: { sigla: { obrigatorio: true, max: 6, padrao: /^[A-Z0-9]+$/ }, descricao: { max: 60 } } },
  // Marcas (2026-12-07): só o nome, que é a chave; os produtos guardam o nome.
  marcas: { chave: 'descricao', rotulo: 'a marca', parecida: { campo: 'descricao' }, campos: { descricao: { obrigatorio: true, max: 80 } } },
  // Grupos de Produtos (2026-12-07): a árvore pelo código (o Cod do Elevor; os produtos apontam por ele), `pai` vazio no primeiro
  // nível; Família é o Tipo do Item do SPED, que o produto herda.
  // Cidades (2026-12-08): o código do Elevor (o da cidade nova vem da Function), nome (como veio, sem maiúsculas), UF, IBGE, CEP,
  // código TOM e alíquota do ISS; nome parecido só é recusado na mesma UF.
  cidades: {
    chave: 'codigo', rotulo: 'a cidade', gerada: true, parecida: { campo: 'nome', entre: 'uf' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, nome: { obrigatorio: true, max: 100, comoVeio: true },
      uf: { obrigatorio: true, max: 2, padrao: /^[A-Z]{2}$/, invalido: 'a sigla do estado' },
      ibge: { max: 7, padrao: /^\d{7}$/, invalido: '7 números', digitos: true }, cep: { max: 8, padrao: /^\d{8}$/, invalido: '8 números', digitos: true },
      tom: { max: 10, padrao: /^\d+$/, invalido: 'só números', digitos: true },
      aliquotaISS: { max: 6, padrao: /^(10|\d)(\.\d{1,2})?$/, invalido: 'de 0 a 10', decimal: true },
    },
  },
  'grupos-produtos': {
    chave: 'codigo', rotulo: 'o grupo', gerada: true, parecida: { campo: 'descricao', entre: 'pai' }, naLista: conferirPai,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 100 },
      pai: { max: 10, padrao: /^\d+$/, invalido: 'o código do grupo pai' },
      familia: { obrigatorio: true, max: 2, padrao: /^(0\d|10|99)$/, invalido: 'um código da lista de famílias' },
    },
  },
};

const semSinais = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Confere e normaliza o item (espaços fora, maiúsculas); devolve o item ou a mensagem do problema. */
export function conferirItem(def: DefCatalogo, entrada: unknown): Item | string {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return 'Item inválido.';
  const bruto = entrada as AnyRecord;
  if (Object.keys(bruto).some((k) => !(k in def.campos))) return 'Campo desconhecido no item.';
  const item: Item = {};
  for (const [campo, regra] of Object.entries(def.campos)) {
    const valor = bruto[campo] ?? '';
    if (typeof valor !== 'string') return `${campo}: texto.`;
    const espacos = valor.trim().replace(/\s+/g, ' ');
    const limpo = regra.digitos ? espacos.replace(/\D/g, '') : regra.decimal ? espacos.replace(',', '.') : regra.comoVeio ? espacos : espacos.toUpperCase();
    if (regra.obrigatorio && !limpo) return `Informe ${campo}.`;
    if (limpo.length > regra.max) return `${campo}: até ${regra.max} letras.`;
    if (limpo && regra.padrao && !regra.padrao.test(limpo)) return `${campo}: ${regra.invalido ?? 'só letras e números, sem espaço'}.`;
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
    if (!item[def.chave] && !(novo && def.gerada)) throw new HttpsError('invalid-argument', `Informe ${def.chave}.`);
    await store.atualizar(catalogo as string, uid, (itens) => {
      if (novo && def.gerada) item[def.chave] = String(Math.max(0, ...itens.map((i) => Number(i[def.chave]) || 0)) + 1);
      const chave = item[def.chave];
      const existe = itens.some((i) => i[def.chave] === chave);
      if (novo && existe) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${chave}.`);
      if (!novo && !existe) throw new HttpsError('not-found', `Não existe ${def.rotulo} ${chave}.`);
      if (def.parecida) {
        const { campo, entre } = def.parecida;
        const parecida = itens.find((i) => i[def.chave] !== chave && (!entre || i[entre] === item[entre]) && semSinais(i[campo]) === semSinais(item[campo]));
        if (parecida) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${parecida[campo]}${entre ? ' no mesmo grupo pai' : ''}.`);
      }
      const problema = def.naLista?.(item, itens);
      if (problema) throw new HttpsError('invalid-argument', problema);
      const lista = novo ? [...itens, item] : itens.map((i) => (i[def.chave] === chave ? item : i));
      return lista.sort((a, b) => (def.gerada ? Number(a[def.chave]) - Number(b[def.chave]) : a[def.chave].localeCompare(b[def.chave], 'pt-BR')));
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

import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';

// Gravação do produto do ERP (erp-produtos/{codigo}), pela ficha de /erp/produtos/:codigo. O cliente não grava a coleção (Rules):
// esta Function confere adm2 (no começo só adm2 usa o ERP) e os campos, e grava numa transação o produto, a entrada dele no
// índice compacto (erp-indices/produtos-N, que a consulta lê) e o histórico (erp-historico). O produto novo recebe o código pelo
// contador (erp-contadores/produtos), com o dígito verificador do Elevor. As listas (ICMS, fornecedores, códigos no fornecedor, a
// posição de estoque e as formulações, desde 2026-12-08) ainda não se editam pela ficha: a gravação as mantém. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/erp-produtos.md e
// 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md. A conversão do Elevor (tools/erp-elevor/limpezaProdutos.ts) monta o mesmo formato.
type AnyRecord = Record<string, unknown>;

export const PARTES_INDICE = 4;
export const parteDoIndice = (codigo: string) => `produtos-${Number(codigo) % PARTES_INDICE}`;

/** O dígito verificador do código (módulo 11, pesos 2 a 9 da direita para a esquerda; resto 0 ou 1 dá 0), como no Elevor. */
export function digitoVerificador(base: number): number {
  const soma = String(base).split('').reverse().reduce((s, d, i) => s + Number(d) * (2 + (i % 8)), 0);
  const resto = 11 - (soma % 11);
  return resto >= 10 ? 0 : resto;
}
export const codigoDaBase = (base: number) => `${base}${digitoVerificador(base)}`;

export const TIPOS = ['peca', 'insumo', 'uso_consumo', 'servico', 'outro'];

/** Os campos que a ficha grava, com a regra de cada um. */
const TEXTOS: Record<string, { max: number; obrigatorio?: true; padrao?: RegExp; erro?: string }> = {
  descricao: { max: 120, obrigatorio: true }, descricaoReduzida: { max: 100 }, referencia: { max: 50 }, observacoes: { max: 4000 },
  ncm: { max: 8, padrao: /^\d{8}$/, erro: 'NCM: 8 números.' }, cest: { max: 7, padrao: /^\d{7}$/, erro: 'CEST: 7 números.' },
  origem: { max: 1, obrigatorio: true, padrao: /^[0-8]$/, erro: 'Origem: de 0 a 8.' },
};
const NUMEROS = ['pesoBruto', 'pesoLiquido', 'largura', 'altura', 'comprimento', 'custoCotacao', 'precoVenda'];
const LOGICOS = ['permiteVendaFracionada', 'ativo'];
const REFERENCIAS = ['tipo', 'grupo', 'marca', 'unidadeVenda', 'unidadeCompra'];
export const CAMPOS_FICHA = [...Object.keys(TEXTOS), ...NUMEROS, ...LOGICOS, ...REFERENCIAS, 'servico'];

export type Catalogos = { grupos: string[]; marcas: string[]; unidades: string[] };

const numeroValido = (v: unknown, max = 1e9) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;

/** Confere o serviço (só quando o produto é serviço ou já tinha); devolve o mapa ou a mensagem. */
function conferirServico(s: unknown): AnyRecord | string {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'Serviço inválido.';
  const x = s as AnyRecord;
  const lista = String(x.listaLC116 ?? '').trim();
  const cnae = String(x.cnae ?? '').replace(/\D/g, '');
  if (lista && !/^\d{2}\.\d{2}$/.test(lista)) return 'Item da LC 116: no formato 07.02.';
  if (cnae && cnae.length !== 7) return 'CNAE: 7 números.';
  for (const c of ['aliquotaISS', 'aliquotaIRRF']) if (!numeroValido(x[c] ?? 0, 100)) return `${c}: de 0 a 100.`;
  return {
    listaLC116: lista, calcularISS: x.calcularISS === true, aliquotaISS: Number(x.aliquotaISS ?? 0), cnae,
    calcularIRRF: x.calcularIRRF === true, aliquotaIRRF: Number(x.aliquotaIRRF ?? 0), reterCSLL: x.reterCSLL === true,
  };
}

/** Confere e normaliza os campos da ficha (texto sem espaços sobrando); devolve os campos ou a mensagem do problema. */
export function conferirProduto(entrada: unknown, cat: Catalogos): AnyRecord | string {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return 'Produto inválido.';
  const bruto = entrada as AnyRecord;
  if (Object.keys(bruto).some((k) => !CAMPOS_FICHA.includes(k))) return 'Campo desconhecido no produto.';
  const p: AnyRecord = {};
  for (const [campo, regra] of Object.entries(TEXTOS)) {
    const v = bruto[campo] ?? '';
    if (typeof v !== 'string') return `${campo}: texto.`;
    const limpo = campo === 'observacoes' ? v.trim() : v.trim().replace(/\s+/g, ' ');
    if (regra.obrigatorio && !limpo) return `Informe ${campo === 'descricao' ? 'a descrição' : campo}.`;
    if (limpo.length > regra.max) return `${campo}: até ${regra.max} letras.`;
    if (limpo && regra.padrao && !regra.padrao.test(limpo)) return regra.erro ?? `${campo}: inválido.`;
    p[campo] = limpo;
  }
  for (const campo of NUMEROS) {
    const v = bruto[campo] ?? 0;
    if (!numeroValido(v)) return `${campo}: um número de 0 em diante.`;
    p[campo] = v;
  }
  for (const campo of LOGICOS) {
    if (typeof (bruto[campo] ?? false) !== 'boolean') return `${campo}: sim ou não.`;
    p[campo] = bruto[campo] ?? false;
  }
  const tipo = bruto.tipo ?? 'outro';
  if (typeof tipo !== 'string' || !TIPOS.includes(tipo)) return 'Tipo inválido.';
  p.tipo = tipo;
  const grupo = String(bruto.grupo ?? '');
  if (!cat.grupos.includes(grupo)) return grupo ? `Não existe o grupo ${grupo}.` : 'Informe o grupo.';
  p.grupo = grupo;
  const marca = String(bruto.marca ?? '').trim();
  if (marca && !cat.marcas.includes(marca)) return `Não existe a marca ${marca}.`;
  p.marca = marca;
  for (const campo of ['unidadeVenda', 'unidadeCompra']) {
    const u = String(bruto[campo] ?? '').trim().toUpperCase();
    if (!cat.unidades.includes(u)) return u ? `Não existe a unidade ${u}.` : `Informe ${campo === 'unidadeVenda' ? 'a unidade de venda' : 'a unidade de compra'}.`;
    p[campo] = u;
  }
  if (bruto.servico !== undefined && bruto.servico !== null) {
    const s = conferirServico(bruto.servico);
    if (typeof s === 'string') return s;
    p.servico = s;
  }
  return p;
}

/** O estoque próprio (tipo 1) somado nas empresas, como na limpeza (estoqueProprio em limpezaProdutos.ts). */
export const estoqueProprio = (estoques: unknown) => Math.round((Array.isArray(estoques) ? (estoques as AnyRecord[]) : [])
  .filter((e) => String(e.tipo) === '1').reduce((t, e) => t + Number(e.saldo ?? 0), 0) * 10000) / 10000;

/** A entrada do produto no índice compacto (a limpeza monta a mesma, em limpezaProdutos.ts). */
export const entradaIndice = (p: AnyRecord) => ({
  codigo: String(p.codigo), descricao: String(p.descricao ?? ''), reduzida: String(p.descricaoReduzida ?? ''), referencia: String(p.referencia ?? ''),
  ncm: String(p.ncm ?? ''), unidade: String(p.unidadeVenda ?? ''), grupo: String(p.grupo ?? ''), marca: String(p.marca ?? ''),
  tipo: String(p.tipo ?? 'outro'), ativo: p.ativo === true, custo: Number(p.custoCotacao ?? 0), preco: Number(p.precoVenda ?? 0),
  estoque: estoqueProprio(p.estoques),
});

/** O que mudou: campo → { antes, depois } (na inclusão, só o depois). */
export function mudancas(antes: AnyRecord | null, depois: AnyRecord): Record<string, AnyRecord> {
  const r: Record<string, AnyRecord> = {};
  for (const [campo, valor] of Object.entries(depois)) {
    const anterior = antes?.[campo];
    if (JSON.stringify(anterior ?? null) !== JSON.stringify(valor ?? null)) r[campo] = antes ? { antes: anterior ?? null, depois: valor } : { depois: valor };
  }
  return r;
}

/** Hoje em Brasília, AAAA-MM-DD (as datas do ERP ficam em texto, sem fuso). */
const hojeBrasilia = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);

export interface TransacaoProdutos {
  lerProduto(codigo: string): Promise<AnyRecord | null>;
  lerContador(): Promise<number>;
  lerIndice(parte: string): Promise<AnyRecord[]>;
  gravarProduto(codigo: string, dados: AnyRecord, novo: boolean): void;
  gravarContador(proximaBase: number): void;
  gravarIndice(parte: string, itens: AnyRecord[]): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpProdutosStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<Catalogos>;
  transacao<T>(fn: (t: TransacaoProdutos) => Promise<T>): Promise<T>;
}

export function createErpProdutosService(store: ErpProdutosStore, hoje = hojeBrasilia) {
  return async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-cadastros')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const { codigo: pedido, produto: entrada } = (data ?? {}) as AnyRecord;
    if (pedido !== undefined && pedido !== null && pedido !== '' && (typeof pedido !== 'string' || !/^\d+$/.test(pedido))) {
      throw new HttpsError('invalid-argument', 'Código inválido.');
    }
    const novo = !pedido;
    const campos = conferirProduto(entrada, await store.catalogos());
    if (typeof campos === 'string') throw new HttpsError('invalid-argument', campos);
    return store.transacao(async (t) => {
      let codigo = novo ? '' : String(pedido);
      let antes: AnyRecord | null = null;
      let proximaBase = 0;
      if (novo) {
        // O próximo código livre pelo contador (um código ocupado, como o de um produto gravado pela limpeza, é pulado).
        proximaBase = await t.lerContador();
        for (let tentativas = 0; ; tentativas++) {
          if (tentativas > 50) throw new HttpsError('aborted', 'Não foi possível dar um código ao produto.');
          codigo = codigoDaBase(proximaBase);
          proximaBase += 1;
          if (!(await t.lerProduto(codigo))) break;
        }
      } else {
        antes = await t.lerProduto(codigo);
        if (!antes) throw new HttpsError('not-found', `Não existe o produto ${codigo}.`);
      }
      const parte = parteDoIndice(codigo);
      const indice = await t.lerIndice(parte);
      const depois: AnyRecord = novo
        ? { codigo, ...campos, dataCadastro: hoje(), icms: [], fornecedores: [], codigosFornecedor: [], estoques: [], formulacoes: [] }
        : { ...antes, ...campos };
      if (!novo && campos.servico === undefined) delete depois.servico;
      const entrada = entradaIndice(depois);
      const itens = [...indice.filter((i) => String(i.codigo) !== codigo), entrada].sort((a, b) => Number(a.codigo) - Number(b.codigo));
      t.gravarProduto(codigo, { ...depois, atualizadoPor: uid }, novo);
      if (novo) t.gravarContador(proximaBase);
      t.gravarIndice(parte, itens);
      t.gravarHistorico({ uid, colecao: 'erp-produtos', codigo, acao: novo ? 'inclusao' : 'alteracao', mudancas: mudancas(antes, novo ? depois : campos) });
      return { codigo };
    });
  };
}

const service = createErpProdutosService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async catalogos() {
    const [grupos, marcas, unidades] = await Promise.all(['grupos-produtos', 'marcas', 'unidades'].map((c) => db.collection('erp-catalogos').doc(c).get()));
    const lista = (s: FirebaseFirestore.DocumentSnapshot, campo: string) =>
      (Array.isArray(s.get('itens')) ? (s.get('itens') as AnyRecord[]) : []).map((i) => String(i[campo] ?? ''));
    return { grupos: lista(grupos, 'codigo'), marcas: lista(marcas, 'descricao'), unidades: lista(unidades, 'sigla') };
  },
  async transacao(fn) {
    return db.runTransaction(async (tx) => fn({
      async lerProduto(codigo) {
        const s = await tx.get(db.collection('erp-produtos').doc(codigo));
        return s.exists ? (s.data() as AnyRecord) : null;
      },
      async lerContador() {
        const s = await tx.get(db.collection('erp-contadores').doc('produtos'));
        const base = Number(s.get('proximaBase'));
        if (!Number.isSafeInteger(base) || base < 1) throw new HttpsError('failed-precondition', 'O contador de produtos não está configurado.');
        return base;
      },
      async lerIndice(parte) {
        const s = await tx.get(db.collection('erp-indices').doc(parte));
        return Array.isArray(s.get('itens')) ? (s.get('itens') as AnyRecord[]) : [];
      },
      gravarProduto(codigo, dados, novo) {
        const ref = db.collection('erp-produtos').doc(codigo);
        const agora = FieldValue.serverTimestamp();
        tx.set(ref, novo ? { ...dados, atualizadoEm: agora, criadoEm: agora } : { ...dados, atualizadoEm: agora });
      },
      gravarContador(proximaBase) { tx.set(db.collection('erp-contadores').doc('produtos'), { proximaBase }, { merge: true }); },
      gravarIndice(parte, itens) { tx.set(db.collection('erp-indices').doc(parte), { itens }, { merge: true }); },
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: FieldValue.serverTimestamp() }); },
    }));
  },
});

export const erpProdutoGravar = onCall({ region: 'southamerica-east1' }, (request) => service(request.auth?.uid, request.data));

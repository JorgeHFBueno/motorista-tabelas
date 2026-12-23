import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { r2 } from './erpTitulos.js';

// Orçamento Financeiro do ERP (2026-12-15; FN_Orcamento do Elevor, que a Ledur quase não usou, por isso começa vazio; The Manuscript,
// 01_FIRESTORE/COLECOES/erp-financeiro.md):
// - erp-orcamento/{ano}: o orçado do ano, uma linha por mês, empresa (vazia = grupo todo), plano de contas (analítico, fora as contas
//   "Não Considerar no Orçamento") e centro de custo (vazio = nenhum). erpOrcamentoGravar grava o que a matriz editou para uma empresa
//   e um centro: valor zero apaga a linha.
// - erp-indices/realizado-{ano}: o realizado do ano, somado por erpOrcamentoRealizado dos lançamentos no banco (erp-movimentos, regime
//   de caixa) pelo rateio de cada um (plano e centro), entrada positiva e saída negativa, por mês e empresa. A tela lê esse documento
//   pronto (1 leitura) e só pede a soma de novo (cerca de 8 mil leituras num ano inteiro) quando ele não existe ou no "Atualizar".
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

export type LinhaOrcamento = { mes: number; empresa: string; plano: string; centro: string; valor: number };
export type PedidoOrcamento = { ano: number; empresa: string; centro: string; valores: Array<{ plano: string; mes: number; valor: number }> };
export type CatalogosOrcamento = { empresas: Set<string>; centros: Set<string>; planos: Map<string, Item> };
export type MovimentoRealizado = { data: string; empresa: string; natureza: 'E' | 'S'; rateio: Array<{ plano: string; centro: string; valor: number }> };

const codigo = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
export const anoValido = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 2000 && v <= 2100 ? v : null);

/** O pedido do Editar/Gravar conferido, ou a mensagem do primeiro problema. */
export function conferirOrcamento(bruto: unknown, c: CatalogosOrcamento): PedidoOrcamento | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Pedido inválido.';
  const b = bruto as AnyRecord;
  const ano = anoValido(b.ano);
  if (ano === null) return 'Ano: de 2000 a 2100.';
  const empresa = codigo(b.empresa), centro = codigo(b.centro);
  if (empresa && !c.empresas.has(empresa)) return `Não existe a empresa ${empresa}.`;
  if (centro && !c.centros.has(centro)) return `Não existe o centro de custo ${centro}.`;
  if (!Array.isArray(b.valores) || !b.valores.length) return 'Nenhum valor para gravar.';
  if (b.valores.length > 6000) return 'Valores demais num pedido.';
  const valores: PedidoOrcamento['valores'] = [];
  const vistos = new Set<string>();
  for (const v of b.valores as AnyRecord[]) {
    const plano = codigo(v?.plano), mes = v?.mes, valor = v?.valor;
    const conta = c.planos.get(plano);
    if (!conta) return `Não existe o plano de contas ${plano}.`;
    if (conta.analitica !== '1') return `A conta ${conta.descricao} é sintética: o orçado dela é a soma das analíticas.`;
    if (conta.foraOrcamento === '1') return `A conta ${conta.descricao} está marcada para não entrar no orçamento.`;
    if (typeof mes !== 'number' || !Number.isInteger(mes) || mes < 1 || mes > 12) return 'Mês: de 1 a 12.';
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 || valor > 999_999_999) return `Valor inválido na conta ${conta.descricao}.`;
    if (vistos.has(`${plano}|${mes}`)) return `A conta ${conta.descricao} veio duas vezes no mesmo mês.`;
    vistos.add(`${plano}|${mes}`);
    valores.push({ plano, mes, valor: r2(valor) });
  }
  return { ano, empresa, centro, valores };
}

/** O orçado do ano com o pedido aplicado: cada valor troca a linha do mesmo mês, empresa, plano e centro; zero apaga. */
export function aplicarOrcamento(itens: LinhaOrcamento[], p: PedidoOrcamento): { itens: LinhaOrcamento[]; gravados: number; apagados: number } {
  const mesma = (l: LinhaOrcamento, v: { plano: string; mes: number }) => l.mes === v.mes && l.empresa === p.empresa && l.plano === v.plano && l.centro === p.centro;
  let lista = [...itens];
  let gravados = 0, apagados = 0;
  for (const v of p.valores) {
    const existia = lista.some((l) => mesma(l, v));
    lista = lista.filter((l) => !mesma(l, v));
    if (!v.valor) { if (existia) apagados++; continue; }
    lista.push({ mes: v.mes, empresa: p.empresa, plano: v.plano, centro: p.centro, valor: v.valor });
    gravados++;
  }
  lista.sort((a, b) => a.mes - b.mes || a.plano.localeCompare(b.plano, 'pt-BR', { numeric: true }) || a.empresa.localeCompare(b.empresa) || a.centro.localeCompare(b.centro));
  return { itens: lista, gravados, apagados };
}

/** O realizado do ano pelos lançamentos no banco: "MM|empresa|plano|centro" → soma do rateio (entrada +, saída −). */
export function somarRealizado(movimentos: MovimentoRealizado[]): Record<string, number> {
  const valores: Record<string, number> = {};
  for (const m of movimentos) {
    const sinal = m.natureza === 'E' ? 1 : -1;
    for (const l of m.rateio ?? []) {
      if (!l?.plano || typeof l.valor !== 'number') continue;
      const k = `${m.data.slice(5, 7)}|${m.empresa ?? ''}|${l.plano}|${l.centro ?? ''}`;
      valores[k] = r2((valores[k] ?? 0) + sinal * l.valor);
    }
  }
  for (const k of Object.keys(valores)) if (!valores[k]) delete valores[k];
  return valores;
}

export interface ErpOrcamentoStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<CatalogosOrcamento>;
  /** Lê o orçado do ano e grava a lista nova (e o histórico) na mesma transação. */
  atualizarOrcamento(ano: number, uid: string, mudar: (itens: LinhaOrcamento[]) => LinhaOrcamento[], historico: AnyRecord): Promise<void>;
  lerMovimentos(de: string, ate: string): Promise<MovimentoRealizado[]>;
  gravarRealizado(ano: number, valores: Record<string, number>, movimentos: number, uid: string): Promise<void>;
}

export function createErpOrcamentoService(store: ErpOrcamentoStore) {
  const autorizar = async (uid: string | undefined): Promise<string> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-financeiro')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return uid;
  };
  return {
    async gravar(uidBruto: string | undefined, data: unknown): Promise<{ gravados: number; apagados: number }> {
      const uid = await autorizar(uidBruto);
      const p = conferirOrcamento(data, await store.catalogos());
      if (typeof p === 'string') throw new HttpsError('invalid-argument', p);
      let resultado = { gravados: 0, apagados: 0 };
      await store.atualizarOrcamento(p.ano, uid, (itens) => {
        const r = aplicarOrcamento(itens, p);
        resultado = { gravados: r.gravados, apagados: r.apagados };
        return r.itens;
      }, { uid, colecao: 'erp-orcamento', codigo: String(p.ano), acao: 'alteracao', mudancas: { empresa: { depois: p.empresa }, centro: { depois: p.centro }, valores: { depois: p.valores.length } } });
      return resultado;
    },
    async realizado(uidBruto: string | undefined, data: unknown): Promise<{ movimentos: number; chaves: number }> {
      const uid = await autorizar(uidBruto);
      const ano = anoValido((data as AnyRecord | undefined)?.ano);
      if (ano === null) throw new HttpsError('invalid-argument', 'Ano: de 2000 a 2100.');
      const movimentos = await store.lerMovimentos(`${ano}-01-01`, `${ano}-12-31`);
      const valores = somarRealizado(movimentos);
      await store.gravarRealizado(ano, valores, movimentos.length, uid);
      return { movimentos: movimentos.length, chaves: Object.keys(valores).length };
    },
  };
}

const mapa = (itens: unknown) => new Map((Array.isArray(itens) ? (itens as Item[]) : []).map((i) => [String(i.codigo), i]));
const lerCatalogo = async (nome: string) => (await db.collection('erp-catalogos').doc(nome).get()).get('itens');

const service = createErpOrcamentoService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async catalogos() {
    const [empresas, centros, planos] = await Promise.all(['empresas', 'centros-custo', 'plano-contas'].map(lerCatalogo));
    return { empresas: new Set(mapa(empresas).keys()), centros: new Set(mapa(centros).keys()), planos: mapa(planos) };
  },
  async atualizarOrcamento(ano, uid, mudar, historico) {
    const ref = db.collection('erp-orcamento').doc(String(ano));
    await db.runTransaction(async (t) => {
      const atual = await t.get(ref);
      const itens = Array.isArray(atual.get('itens')) ? (atual.get('itens') as LinhaOrcamento[]) : [];
      t.set(ref, { ano, itens: mudar(itens), atualizadoPor: uid, atualizadoEm: FieldValue.serverTimestamp() });
      t.set(db.collection('erp-historico').doc(), { ...historico, quando: FieldValue.serverTimestamp() });
    });
  },
  async lerMovimentos(de, ate) {
    const s = await db.collection('erp-movimentos').where('data', '>=', de).where('data', '<=', ate)
      .select('data', 'empresa', 'natureza', 'rateio').get();
    return s.docs.map((d) => d.data() as MovimentoRealizado);
  },
  async gravarRealizado(ano, valores, movimentos, uid) {
    await db.collection('erp-indices').doc(`realizado-${ano}`).set({ ano, valores, movimentos, calculadoPor: uid, calculadoEm: FieldValue.serverTimestamp() });
  },
});

export const erpOrcamentoGravar = onCall({ region: 'southamerica-east1' }, (request) => service.gravar(request.auth?.uid, request.data));
export const erpOrcamentoRealizado = onCall({ region: 'southamerica-east1', timeoutSeconds: 120, memory: '512MiB' }, (request) => service.realizado(request.auth?.uid, request.data));

import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { aplicarNoSaldo, type Movimento, type Saldos } from './erpBaixas.js';
import { dataValida, NUMERACAO_INICIAL, r2 } from './erpTitulos.js';

// Bancos/Caixa do ERP (Módulo 2 — Financeiro, parte 3; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Projeto do banco do
// Financeiro"): o lançamento direto na conta, sem título (tarifa, rendimento, IOF, saldo inicial), e a transferência entre contas (dois
// movimentos ligados, a saída de uma e a entrada da outra). Numa transação, a Function grava o movimento (erp-movimentos), o saldo do
// mês da conta e dos meses seguintes (erp-saldos, escolha C) e o histórico. A exclusão tira o lançamento (ou os dois lados da
// transferência) e corrige os saldos; o movimento de um recibo sai pela Exclusão de Baixas, e o conciliado não sai.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

export type CatalogosMovimento = { contas: Map<string, Item>; planos: Map<string, Item>; centros: Map<string, Item>; subcentros: Map<string, Item> };
type Lancamento = {
  tipo: 'lancamento'; conta: string; data: string; natureza: 'E' | 'S'; valor: number; historico: string; documento: string;
  plano: string; centro: string; subcentro: string; saldoInicial: boolean;
};
type Transferencia = { tipo: 'transferencia'; origem: string; destino: string; data: string; valor: number; historico: string; documento: string };

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max + 1) : '');
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? r2(v) : typeof v === 'string' && v.trim() ? r2(Number(v.replace(/\./g, '').replace(',', '.'))) : NaN);
const codigo = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** Confere o lançamento ou a transferência contra os catálogos; devolve o pedido ou a mensagem do primeiro problema. */
export function conferirMovimento(bruto: unknown, c: CatalogosMovimento, hoje: string): Lancamento | Transferencia | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Lançamento inválido.';
  const b = bruto as AnyRecord;
  const data = codigo(b.data), valor = numero(b.valor), historico = texto(b.historico, 200), documento = texto(b.documento, 30);
  if (!dataValida(data)) return 'Data inválida.';
  if (data > hoje) return 'A data não pode ser depois de hoje.';
  if (!(valor > 0) || valor > 999_999_999) return 'Informe o valor.';
  if (!historico) return 'Informe o histórico.';
  if (historico.length > 200) return 'Histórico: até 200 letras.';
  if (documento.length > 30) return 'Documento: até 30 letras.';
  if (b.tipo === 'transferencia') {
    const origem = codigo(b.origem), destino = codigo(b.destino);
    if (!c.contas.has(origem) || !c.contas.has(destino)) return 'Escolha as duas contas.';
    if (origem === destino) return 'A origem e o destino são a mesma conta.';
    return { tipo: 'transferencia', origem, destino, data, valor, historico, documento };
  }
  if (b.tipo !== 'lancamento') return 'Tipo: lançamento ou transferência.';
  const l: Lancamento = {
    tipo: 'lancamento', conta: codigo(b.conta), data, natureza: b.natureza === 'E' ? 'E' : b.natureza === 'S' ? 'S' : ('' as 'E'), valor, historico, documento,
    plano: codigo(b.plano), centro: codigo(b.centro), subcentro: codigo(b.subcentro), saldoInicial: b.saldoInicial === true,
  };
  if (!c.contas.has(l.conta)) return 'Escolha a conta.';
  if (!l.natureza) return 'Escolha crédito (entra) ou débito (sai).';
  if (l.saldoInicial) {
    if (l.plano || l.centro || l.subcentro) return 'O saldo inicial não tem plano de contas nem centro de custo.';
    return l;
  }
  if (!l.plano) return 'Escolha o plano de contas.';
  const plano = c.planos.get(l.plano);
  if (!plano) return 'Plano de contas desconhecido.';
  if (plano.analitica !== '1') return 'O plano de contas precisa ser uma conta analítica.';
  if (l.centro) {
    const centro = c.centros.get(l.centro);
    if (!centro) return 'Centro de custo desconhecido.';
    if (l.subcentro && !(centro.subcentros ?? '').split(',').includes(l.subcentro)) return `O subcentro não é do centro ${centro.descricao}.`;
  } else if (l.subcentro) return 'Escolha o centro de custo do subcentro.';
  if (l.subcentro && !c.subcentros.has(l.subcentro)) return 'Subcentro desconhecido.';
  return l;
}

export interface TransacaoMovimentos {
  lerMovimento(codigo: string): Promise<Movimento | null>;
  lerContador(): Promise<number | null>;
  lerSaldos(conta: string): Promise<Saldos>;
  gravarMovimento(m: Movimento): void;
  apagarMovimento(codigo: string): void;
  gravarContador(proximo: number): void;
  gravarSaldos(conta: string, meses: Saldos): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpMovimentosStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<CatalogosMovimento>;
  transacao<T>(fn: (t: TransacaoMovimentos) => Promise<T>): Promise<T>;
}

const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
/** O lançamento no saldo: a entrada soma, a saída tira; `sinal` -1 desfaz. */
const noSaldo = (meses: Saldos, m: Pick<Movimento, 'data' | 'natureza' | 'valor'>, sinal: 1 | -1) =>
  aplicarNoSaldo(meses, m.data.slice(0, 7), m.natureza === 'E' ? sinal * m.valor : 0, m.natureza === 'S' ? sinal * m.valor : 0);

export function createErpMovimentosService(store: ErpMovimentosStore, hoje = hojeBrasilia) {
  const autorizar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-financeiro')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  };

  /** Os próximos `n` códigos livres de movimento (a partir de 1.000.000), conferindo que não existem. */
  const livres = async (t: TransacaoMovimentos, n: number) => {
    let proximo = (await t.lerContador()) ?? NUMERACAO_INICIAL;
    const codigos: number[] = [];
    for (let tentativas = 0; codigos.length < n; tentativas++) {
      if (tentativas > 50) throw new HttpsError('aborted', 'Não foi possível numerar o lançamento.');
      if (!(await t.lerMovimento(String(proximo)))) codigos.push(proximo);
      proximo += 1;
    }
    return { codigos: codigos.map(String), proximo };
  };

  /** Grava o lançamento manual ou a transferência (os dois lados), com os saldos, numa transação. */
  const gravar = async (uid: string | undefined, data: unknown): Promise<{ codigos: string[] }> => {
    await autorizar(uid);
    const c = await store.catalogos();
    const p = conferirMovimento(data, c, hoje());
    const empresa = (conta: string) => c.contas.get(conta)?.empresa ?? '';
    if (typeof p === 'string') throw new HttpsError('invalid-argument', p);
    return store.transacao(async (t) => {
      const base = { data: p.data, valor: p.valor, historico: p.historico, documento: p.documento, pessoa: '', nomePessoa: '', baixas: [], juros: 0, multa: 0, desconto: 0, conciliacao: null };
      if (p.tipo === 'lancamento') {
        const { codigos, proximo } = await livres(t, 1);
        const saldos = await t.lerSaldos(p.conta);
        const m: Movimento = {
          ...base, codigo: codigos[0], conta: p.conta, empresa: empresa(p.conta), natureza: p.natureza, origem: { tipo: 'lancamento', codigo: codigos[0] },
          rateio: p.saldoInicial ? [] : [{ plano: p.plano, centro: p.centro, subcentro: p.subcentro, valor: p.valor }], saldoInicial: p.saldoInicial,
        };
        t.gravarMovimento(m);
        t.gravarContador(proximo);
        t.gravarSaldos(p.conta, noSaldo(saldos, m, 1));
        t.gravarHistorico({ uid, colecao: 'erp-movimentos', codigo: m.codigo, acao: 'inclusao', mudancas: { valor: { depois: m.valor }, conta: { depois: m.conta } } });
        return { codigos };
      }
      const { codigos, proximo } = await livres(t, 2);
      const [saldosOrigem, saldosDestino] = [await t.lerSaldos(p.origem), await t.lerSaldos(p.destino)];
      const origem = { tipo: 'transferencia' as const, codigo: codigos[0] };
      const sai: Movimento = { ...base, codigo: codigos[0], conta: p.origem, empresa: empresa(p.origem), natureza: 'S', origem, rateio: [], contrapartida: { conta: p.destino, movimento: codigos[1] } };
      const entra: Movimento = { ...base, codigo: codigos[1], conta: p.destino, empresa: empresa(p.destino), natureza: 'E', origem, rateio: [], contrapartida: { conta: p.origem, movimento: codigos[0] } };
      for (const m of [sai, entra]) {
        t.gravarMovimento(m);
        t.gravarHistorico({ uid, colecao: 'erp-movimentos', codigo: m.codigo, acao: 'inclusao', mudancas: { valor: { depois: m.valor }, conta: { depois: m.conta } } });
      }
      t.gravarContador(proximo);
      t.gravarSaldos(p.origem, noSaldo(saldosOrigem, sai, 1));
      t.gravarSaldos(p.destino, noSaldo(saldosDestino, entra, 1));
      return { codigos };
    });
  };

  /** Exclui o lançamento manual ou a transferência inteira (os dois lados), corrigindo os saldos. */
  const excluir = async (uid: string | undefined, data: unknown): Promise<{ codigos: string[] }> => {
    await autorizar(uid);
    const cod = codigo((data as AnyRecord | null)?.codigo);
    if (!/^\d+$/.test(cod)) throw new HttpsError('invalid-argument', 'Lançamento inválido.');
    return store.transacao(async (t) => {
      const m = await t.lerMovimento(cod);
      if (!m) throw new HttpsError('not-found', `Não existe o lançamento ${cod}.`);
      if (m.origem.tipo === 'recibo') throw new HttpsError('failed-precondition', `É o pagamento do recibo ${m.origem.codigo}: exclua pela Exclusão de Baixas.`);
      if (m.origem.tipo === 'cheque') throw new HttpsError('failed-precondition', 'É a compensação (ou a devolução) de um cheque: mude o status do cheque.');
      if (m.origem.tipo === 'adiantamento' || m.origem.tipo === 'nota') throw new HttpsError('failed-precondition', `Veio do Elevor com ${m.origem.tipo === 'nota' ? `a nota ${m.origem.codigo}` : `o adiantamento (título ${m.origem.codigo})`} e não se exclui por aqui.`);
      const par = m.contrapartida ? await t.lerMovimento(m.contrapartida.movimento) : null;
      const todos = par ? [m, par] : [m];
      const saldos = await Promise.all(todos.map((x) => t.lerSaldos(x.conta)));
      if (todos.some((x) => x.conciliacao)) throw new HttpsError('failed-precondition', 'O lançamento está conciliado com o extrato: desfaça a conciliação antes.');
      todos.forEach((x, k) => {
        t.apagarMovimento(x.codigo);
        t.gravarSaldos(x.conta, noSaldo(saldos[k], x, -1));
        t.gravarHistorico({ uid, colecao: 'erp-movimentos', codigo: x.codigo, acao: 'exclusao', mudancas: {}, antes: x });
      });
      return { codigos: todos.map((x) => x.codigo) };
    });
  };

  return { gravar, excluir };
}

const mapa = (itens: unknown) => new Map((Array.isArray(itens) ? (itens as Item[]) : []).map((i) => [String(i.codigo), i]));
const lerCatalogo = async (nome: string) => (await db.collection('erp-catalogos').doc(nome).get()).get('itens');

const service = createErpMovimentosService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const [contas, planos, centros, subcentros] = await Promise.all(['contas-bancarias', 'plano-contas', 'centros-custo', 'subcentros-custo'].map(lerCatalogo));
    return { contas: mapa(contas), planos: mapa(planos), centros: mapa(centros), subcentros: mapa(subcentros) };
  },
  async transacao(fn) {
    return db.runTransaction(async (tx) => {
      const agora = () => FieldValue.serverTimestamp();
      return fn({
        async lerMovimento(c) {
          const s = await tx.get(db.collection('erp-movimentos').doc(c));
          return s.exists ? (s.data() as Movimento) : null;
        },
        async lerContador() {
          const n = Number((await tx.get(db.collection('erp-contadores').doc('movimentos'))).get('proximo'));
          return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
        },
        async lerSaldos(conta) {
          const meses = (await tx.get(db.collection('erp-saldos').doc(conta))).get('meses');
          return meses && typeof meses === 'object' ? (meses as Saldos) : {};
        },
        gravarMovimento(m) { tx.set(db.collection('erp-movimentos').doc(m.codigo), { ...m, criadoEm: agora() }); },
        apagarMovimento(c) { tx.delete(db.collection('erp-movimentos').doc(c)); },
        gravarContador(proximo) { tx.set(db.collection('erp-contadores').doc('movimentos'), { proximo }, { merge: true }); },
        gravarSaldos(conta, meses) { tx.set(db.collection('erp-saldos').doc(conta), { conta, meses, atualizadoEm: agora() }); },
        gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
      });
    });
  },
});

export const erpMovimentoGravar = onCall({ region: 'southamerica-east1' }, (request) => service.gravar(request.auth?.uid, request.data));
export const erpMovimentoExcluir = onCall({ region: 'southamerica-east1' }, (request) => service.excluir(request.auth?.uid, request.data));

import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { aplicarNoSaldo, type Movimento, type Saldos } from './erpBaixas.js';
import { dataValida, NUMERACAO_INICIAL, r2 } from './erpTitulos.js';

// Cheques do ERP (Módulo 2 — Financeiro, parte 5; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Projeto do banco do
// Financeiro"): erp-cheques/{codigo}, emitido (a fornecedor) ou recebido (de cliente), com as movimentações de status dentro. Os
// status são os 3 do Elevor (que não têm conta nem plano configurados): Aberto (o padrão), Compensado (lança o valor na conta e
// liquida o cheque) e Devolvido (desfaz: lança o estorno na mesma conta, sem apagar o lançamento, que pode estar conciliado).
// Cheque e lançamento são numerados a partir de 1.000.000 (escolha D). O CPF/CNPJ do titular fica em claro, protegido pelas Rules
// (decisão do projeto do banco, como o CPF de cliente).
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

export type StatusCheque = 'aberto' | 'compensado' | 'devolvido';
export const STATUS_CHEQUE: Record<StatusCheque, string> = { aberto: 'Aberto', compensado: 'Compensado', devolvido: 'Devolvido' };
export type MovimentacaoCheque = { data: string; status: StatusCheque; conta: string; movimento: string; observacao: string; uid: string };
export type Cheque = {
  codigo: string; tipo: 'E' | 'R'; empresa: string; pessoa: string; nomePessoa: string; numero: string; banco: string; titular: string; documentoTitular: string;
  valor: number; data: string; vencimento: string; observacao: string; status: StatusCheque; conta: string; liquidado: boolean; dataLiquidacao: string;
  movimentacoes: MovimentacaoCheque[];
};

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max + 1) : '');
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? r2(v) : typeof v === 'string' && v.trim() ? r2(Number(v.replace(/\./g, '').replace(',', '.'))) : NaN);
const codigo = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** Os dígitos do CPF (11) ou CNPJ (14) conferidos pelo dígito verificador; '' se vazio; null se inválido. */
export function documentoValido(bruto: string): string | null {
  const d = bruto.replace(/\D/g, '');
  if (!d) return '';
  const dv = (base: string, pesos: number[]) => { const s = pesos.reduce((t, p, i) => t + Number(base[i]) * p, 0) % 11; return s < 2 ? 0 : 11 - s; };
  if (d.length === 11 && !/^(\d)\1+$/.test(d)) {
    const p1 = dv(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]), p2 = dv(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    return p1 === Number(d[9]) && p2 === Number(d[10]) ? d : null;
  }
  if (d.length === 14 && !/^(\d)\1+$/.test(d)) {
    const p1 = dv(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]), p2 = dv(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    return p1 === Number(d[12]) && p2 === Number(d[13]) ? d : null;
  }
  return null;
}

type DadosCheque = Pick<Cheque, 'tipo' | 'empresa' | 'pessoa' | 'numero' | 'banco' | 'titular' | 'documentoTitular' | 'valor' | 'data' | 'vencimento' | 'observacao'>;
/** Confere os dados do cheque; devolve os dados ou a mensagem do primeiro problema. */
export function conferirCheque(bruto: unknown, empresas: Map<string, Item>, hoje: string): DadosCheque | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Cheque inválido.';
  const b = bruto as AnyRecord;
  if (b.tipo !== 'E' && b.tipo !== 'R') return 'Tipo: emitido ou recebido.';
  const documento = documentoValido(codigo(b.documentoTitular));
  const c: DadosCheque = {
    tipo: b.tipo, empresa: codigo(b.empresa), pessoa: codigo(b.pessoa), numero: texto(b.numero, 20).toUpperCase(), banco: texto(b.banco, 60).toUpperCase(),
    titular: texto(b.titular, 80).toUpperCase(), documentoTitular: documento ?? '', valor: numero(b.valor), data: codigo(b.data) || hoje, vencimento: codigo(b.vencimento),
    observacao: texto(b.observacao, 500),
  };
  if (!empresas.has(c.empresa)) return 'Escolha a empresa.';
  if (!/^\d+$/.test(c.pessoa)) return 'Escolha o cliente/fornecedor.';
  if (!c.numero) return 'Informe o número do cheque.';
  if (c.numero.length > 20) return 'Número: até 20 letras.';
  if (c.banco.length > 60) return 'Banco: até 60 letras.';
  if (c.titular.length > 80) return 'Titular: até 80 letras.';
  if (documento === null) return 'CPF/CNPJ do titular inválido.';
  if (!(c.valor > 0) || c.valor > 999_999_999) return 'Informe o valor.';
  if (!dataValida(c.data) || c.data > hoje) return 'Data de lançamento inválida (não pode ser depois de hoje).';
  if (!dataValida(c.vencimento)) return 'Informe o vencimento (bom para).';
  if (c.observacao.length > 500) return 'OBS: até 500 letras.';
  return c;
}

/** As trocas de status permitidas: do Aberto para Compensado ou Devolvido; do Compensado para Devolvido; do Devolvido para Aberto (reapresentar) ou Compensado. */
export const TROCAS: Record<StatusCheque, StatusCheque[]> = { aberto: ['compensado', 'devolvido'], compensado: ['devolvido'], devolvido: ['aberto', 'compensado'] };

export interface TransacaoCheques {
  lerCheque(codigo: string): Promise<Cheque | null>;
  lerMovimento(codigo: string): Promise<Movimento | null>;
  lerContador(nome: 'cheques' | 'movimentos'): Promise<number | null>;
  lerSaldos(conta: string): Promise<Saldos>;
  gravarCheque(c: Cheque, novo: boolean): void;
  apagarCheque(codigo: string): void;
  gravarMovimento(m: Movimento): void;
  gravarContador(nome: 'cheques' | 'movimentos', proximo: number): void;
  gravarSaldos(conta: string, meses: Saldos): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpChequesStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<{ empresas: Map<string, Item>; contas: Map<string, Item> }>;
  nomePessoa(codigo: string): Promise<string | null>;
  transacao<T>(fn: (t: TransacaoCheques) => Promise<T>): Promise<T>;
}

const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export function createErpChequesService(store: ErpChequesStore, hoje = hojeBrasilia) {
  const autorizar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-financeiro')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  };
  const pedirCodigo = (v: unknown) => {
    const c = codigo(v);
    if (!/^\d+$/.test(c)) throw new HttpsError('invalid-argument', 'Código inválido.');
    return c;
  };
  const livre = async (t: TransacaoCheques, nome: 'cheques' | 'movimentos') => {
    let n = (await t.lerContador(nome)) ?? NUMERACAO_INICIAL;
    for (let tentativas = 0; ; tentativas++) {
      if (tentativas > 50) throw new HttpsError('aborted', 'Não foi possível numerar.');
      const ocupado = nome === 'cheques' ? await t.lerCheque(String(n)) : await t.lerMovimento(String(n));
      if (!ocupado) return n;
      n += 1;
    }
  };

  /** Grava o cheque novo (no status Aberto) ou altera os dados do cheque que nunca foi compensado. */
  const gravar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    await autorizar(uid);
    const { codigo: pedido, cheque: bruto } = (data ?? {}) as AnyRecord;
    const novo = pedido === undefined || pedido === null || pedido === '';
    const cod = novo ? '' : pedirCodigo(pedido);
    const c = conferirCheque(bruto, (await store.catalogos()).empresas, hoje());
    if (typeof c === 'string') throw new HttpsError('invalid-argument', c);
    const nomePessoa = await store.nomePessoa(c.pessoa);
    if (nomePessoa === null) throw new HttpsError('invalid-argument', `Não existe a pessoa ${c.pessoa}.`);
    return store.transacao(async (t) => {
      if (novo) {
        const n = await livre(t, 'cheques');
        const cheque: Cheque = { ...c, codigo: String(n), nomePessoa, status: 'aberto', conta: '', liquidado: false, dataLiquidacao: '', movimentacoes: [] };
        t.gravarCheque(cheque, true);
        t.gravarContador('cheques', n + 1);
        t.gravarHistorico({ uid, colecao: 'erp-cheques', codigo: cheque.codigo, acao: 'inclusao', mudancas: { numero: { depois: c.numero }, valor: { depois: c.valor } } });
        return { codigo: cheque.codigo };
      }
      const antes = await t.lerCheque(cod);
      if (!antes) throw new HttpsError('not-found', `Não existe o cheque ${cod}.`);
      if (antes.movimentacoes.some((m) => m.movimento)) throw new HttpsError('failed-precondition', 'Cheque que já movimentou o banco não muda de dados.');
      const depois: Cheque = { ...antes, ...c, nomePessoa };
      t.gravarCheque(depois, false);
      const mudancas = Object.fromEntries(Object.keys(c).filter((k) => JSON.stringify(antes[k as keyof Cheque]) !== JSON.stringify(depois[k as keyof Cheque]))
        .map((k) => [k, k === 'documentoTitular' ? { alterado: true } : { antes: antes[k as keyof Cheque], depois: depois[k as keyof Cheque] }]));
      t.gravarHistorico({ uid, colecao: 'erp-cheques', codigo: cod, acao: 'alteracao', mudancas });
      return { codigo: cod };
    });
  };

  /** Troca o status: Compensado lança o valor na conta (recebido entra, emitido sai) e liquida; Devolvido depois de compensado lança o estorno. */
  const status = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; movimento: string }> => {
    await autorizar(uid);
    const b = (data ?? {}) as AnyRecord;
    const cod = pedirCodigo(b.codigo);
    const novo = codigo(b.status) as StatusCheque;
    if (!(novo in STATUS_CHEQUE)) throw new HttpsError('invalid-argument', 'Status desconhecido.');
    const quando = codigo(b.data) || hoje();
    const observacao = texto(b.observacao, 200);
    if (!dataValida(quando) || quando > hoje()) throw new HttpsError('invalid-argument', 'Data inválida (não pode ser depois de hoje).');
    const { contas } = await store.catalogos();
    return store.transacao(async (t) => {
      const antes = await t.lerCheque(cod);
      if (!antes) throw new HttpsError('not-found', `Não existe o cheque ${cod}.`);
      if (!TROCAS[antes.status].includes(novo)) throw new HttpsError('failed-precondition', `Do status ${STATUS_CHEQUE[antes.status]} não se passa para ${STATUS_CHEQUE[novo]}.`);
      if (quando < antes.data) throw new HttpsError('invalid-argument', 'A data não pode ser antes do lançamento do cheque.');
      // Compensar: na conta escolhida. Devolver um compensado: na conta em que ele foi compensado (o estorno).
      const estorno = novo === 'devolvido' && antes.status === 'compensado';
      const conta = novo === 'compensado' ? codigo(b.conta) : estorno ? antes.conta : '';
      if (novo === 'compensado' && !contas.has(conta)) throw new HttpsError('invalid-argument', 'Escolha a conta em que o cheque foi compensado.');
      const mexe = novo === 'compensado' || estorno;
      const n = mexe ? await livre(t, 'movimentos') : 0;
      const saldos = mexe ? await t.lerSaldos(conta) : {};
      let movimento = '';
      if (mexe) {
        // Recebido compensado entra; emitido compensado sai; o estorno faz o contrário.
        const entra = (antes.tipo === 'R') !== estorno;
        const mov: Movimento = {
          codigo: String(n), conta, empresa: antes.empresa, data: quando, natureza: entra ? 'E' : 'S', valor: antes.valor,
          historico: `${estorno ? 'DEVOLUÇÃO DO ' : ''}CHEQUE ${antes.numero} ${antes.tipo === 'R' ? 'RECEBIDO DE' : 'EMITIDO A'} ${antes.nomePessoa}`.slice(0, 200),
          documento: `Cheque ${antes.numero}`.slice(0, 30), pessoa: antes.pessoa, nomePessoa: antes.nomePessoa, origem: { tipo: 'cheque', codigo: cod }, baixas: [],
          rateio: [], juros: 0, multa: 0, desconto: 0, conciliacao: null,
        };
        t.gravarMovimento(mov);
        t.gravarContador('movimentos', n + 1);
        t.gravarSaldos(conta, aplicarNoSaldo(saldos, quando.slice(0, 7), entra ? mov.valor : 0, entra ? 0 : mov.valor));
        t.gravarHistorico({ uid, colecao: 'erp-movimentos', codigo: mov.codigo, acao: 'inclusao', mudancas: { valor: { depois: mov.valor }, conta: { depois: conta }, cheque: { depois: cod } } });
        movimento = mov.codigo;
      }
      const depois: Cheque = {
        ...antes, status: novo, conta: novo === 'compensado' ? conta : estorno ? '' : antes.conta, liquidado: novo === 'compensado',
        dataLiquidacao: novo === 'compensado' ? quando : '',
        movimentacoes: [...antes.movimentacoes, { data: quando, status: novo, conta, movimento, observacao, uid: uid! }],
      };
      t.gravarCheque(depois, false);
      t.gravarHistorico({ uid, colecao: 'erp-cheques', codigo: cod, acao: 'status', mudancas: { status: { antes: antes.status, depois: novo } } });
      return { codigo: cod, movimento };
    });
  };

  /** Exclui o cheque que nunca movimentou o banco. */
  const excluir = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    await autorizar(uid);
    const cod = pedirCodigo((data as AnyRecord | null)?.codigo);
    return store.transacao(async (t) => {
      const antes = await t.lerCheque(cod);
      if (!antes) throw new HttpsError('not-found', `Não existe o cheque ${cod}.`);
      if (antes.movimentacoes.some((m) => m.movimento)) throw new HttpsError('failed-precondition', 'Cheque que já movimentou o banco não se exclui: devolva-o.');
      t.apagarCheque(cod);
      t.gravarHistorico({ uid, colecao: 'erp-cheques', codigo: cod, acao: 'exclusao', mudancas: {}, antes: { ...antes, documentoTitular: antes.documentoTitular ? 'informado' : '' } });
      return { codigo: cod };
    });
  };

  return { gravar, status, excluir };
}

const mapa = (itens: unknown) => new Map((Array.isArray(itens) ? (itens as Item[]) : []).map((i) => [String(i.codigo), i]));
const lerCatalogo = async (nome: string) => (await db.collection('erp-catalogos').doc(nome).get()).get('itens');

const service = createErpChequesService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const [empresas, contas] = await Promise.all(['empresas', 'contas-bancarias'].map(lerCatalogo));
    return { empresas: mapa(empresas), contas: mapa(contas) };
  },
  async nomePessoa(c) {
    const s = await db.collection('erp-pessoas').doc(c).get();
    return s.exists ? String(s.get('nome') ?? '') : null;
  },
  async transacao(fn) {
    return db.runTransaction(async (tx) => {
      const ler = async <T>(colecao: string, id: string) => {
        const s = await tx.get(db.collection(colecao).doc(id));
        return s.exists ? (s.data() as T) : null;
      };
      const agora = () => FieldValue.serverTimestamp();
      return fn({
        lerCheque: (c) => ler<Cheque>('erp-cheques', c),
        lerMovimento: (c) => ler<Movimento>('erp-movimentos', c),
        async lerContador(nome) {
          const n = Number((await ler<AnyRecord>('erp-contadores', nome))?.proximo);
          return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
        },
        async lerSaldos(conta) {
          const meses = (await ler<AnyRecord>('erp-saldos', conta))?.meses;
          return meses && typeof meses === 'object' ? (meses as Saldos) : {};
        },
        gravarCheque(c, novo) { tx.set(db.collection('erp-cheques').doc(c.codigo), novo ? { ...c, criadoEm: agora(), atualizadoEm: agora() } : { ...c, atualizadoEm: agora() }, { merge: !novo }); },
        apagarCheque(c) { tx.delete(db.collection('erp-cheques').doc(c)); },
        gravarMovimento(m) { tx.set(db.collection('erp-movimentos').doc(m.codigo), { ...m, criadoEm: agora() }); },
        gravarContador(nome, proximo) { tx.set(db.collection('erp-contadores').doc(nome), { proximo }, { merge: true }); },
        gravarSaldos(conta, meses) { tx.set(db.collection('erp-saldos').doc(conta), { conta, meses, atualizadoEm: agora() }); },
        gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
      });
    });
  },
});

export const erpChequeGravar = onCall({ region: 'southamerica-east1' }, (request) => service.gravar(request.auth?.uid, request.data));
export const erpChequeStatus = onCall({ region: 'southamerica-east1' }, (request) => service.status(request.auth?.uid, request.data));
export const erpChequeExcluir = onCall({ region: 'southamerica-east1' }, (request) => service.excluir(request.auth?.uid, request.data));

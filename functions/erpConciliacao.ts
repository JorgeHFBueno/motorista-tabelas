import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { aplicarNoSaldo, type Movimento, type Saldos } from './erpBaixas.js';
import { conferirMovimento, type CatalogosMovimento } from './erpMovimentos.js';
import { dataValida, NUMERACAO_INICIAL, r2 } from './erpTitulos.js';

// Extrato do banco e conciliação do ERP (Módulo 2 — Financeiro, parte 4; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md,
// "Projeto do banco do Financeiro"). O OFX é lido no navegador; erpExtratoImportar grava as transações em erp-extratos/{conta}_{fitid}
// (o mesmo OFX importado de novo não duplica). erpConciliar casa linhas do extrato com movimentos da mesma conta (N para N, as somas
// iguais) numa conciliação (erp-conciliacoes) e marca os dois lados; erpConciliarLancando cria o lançamento a partir de uma linha do
// extrato e já concilia; erpDesconciliar desfaz; erpExtratoIgnorar marca (ou desmarca) a linha que não entra na conciliação.
// Conciliação numerada a partir de 1.000.000 (escolha D). As regras de lançamento automático vêm depois, com a limpeza das do Elevor.
type AnyRecord = Record<string, unknown>;

export type LinhaExtrato = {
  codigo: string; conta: string; data: string; valor: number; historico: string; documento: string; fitid: string;
  conciliacao: string | null; ignorado: boolean;
};
export type Conciliacao = {
  codigo: string; conta: string; extratos: string[]; movimentos: string[]; valor: number; tipo: 'manual' | 'lancamento'; uid: string;
};

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const codigo = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
/** O valor do movimento com sinal, como no extrato do banco: a entrada soma, a saída tira. */
export const comSinal = (m: Pick<Movimento, 'natureza' | 'valor'>) => (m.natureza === 'E' ? m.valor : -m.valor);

/**
 * O ID da linha do extrato: a conta e o FITID do banco (os caracteres que o Firestore não aceita viram "_"). Sem FITID, um resumo da
 * data, do valor, do documento e do histórico, com a ordem da repetição no arquivo (duas tarifas iguais no mesmo dia são duas linhas).
 */
export function idsDoExtrato(conta: string, linhas: Array<Pick<LinhaExtrato, 'data' | 'valor' | 'documento' | 'historico' | 'fitid'>>): string[] {
  const vistos = new Map<string, number>();
  return linhas.map((l) => {
    if (l.fitid) return `${conta}_${l.fitid.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120)}`;
    const base = createHash('sha1').update(`${l.data}|${l.valor.toFixed(2)}|${l.documento}|${l.historico}`).digest('hex').slice(0, 16);
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return `${conta}_s${base}${n > 1 ? `-${n}` : ''}`;
  });
}

/** Confere as transações lidas do OFX; devolve as linhas (sem código) ou a mensagem do primeiro problema. */
export function conferirImportacao(bruto: unknown, contas: Set<string>, hoje: string):
  { conta: string; linhas: Array<Omit<LinhaExtrato, 'codigo' | 'conta' | 'conciliacao' | 'ignorado'>> } | string {
  const b = (bruto ?? {}) as AnyRecord;
  const conta = codigo(b.conta);
  if (!contas.has(conta)) return 'Escolha a conta do extrato.';
  if (!Array.isArray(b.linhas) || !b.linhas.length) return 'O arquivo não tem transações.';
  if (b.linhas.length > 2000) return 'Até 2.000 transações por arquivo.';
  const linhas = [];
  for (const [i, x] of (b.linhas as AnyRecord[]).entries()) {
    const l = { data: codigo(x?.data), valor: typeof x?.valor === 'number' ? r2(x.valor) : NaN, fitid: texto(x?.fitid, 120), documento: texto(x?.documento, 40), historico: texto(x?.historico, 200).toUpperCase() };
    if (!dataValida(l.data) || l.data > hoje) return `Transação ${i + 1}: data inválida.`;
    if (!Number.isFinite(l.valor) || l.valor === 0 || Math.abs(l.valor) > 999_999_999) return `Transação ${i + 1}: valor inválido.`;
    linhas.push(l);
  }
  return { conta, linhas };
}

export interface TransacaoConciliacao {
  lerExtrato(codigo: string): Promise<LinhaExtrato | null>;
  lerMovimento(codigo: string): Promise<Movimento | null>;
  lerConciliacao(codigo: string): Promise<Conciliacao | null>;
  lerContador(nome: 'conciliacoes' | 'movimentos'): Promise<number | null>;
  lerSaldos(conta: string): Promise<Saldos>;
  marcarExtrato(codigo: string, campos: Partial<LinhaExtrato>): void;
  marcarMovimento(codigo: string, conciliacao: string | null): void;
  gravarMovimento(m: Movimento): void;
  gravarConciliacao(c: Conciliacao): void;
  apagarConciliacao(codigo: string): void;
  gravarContador(nome: 'conciliacoes' | 'movimentos', proximo: number): void;
  gravarSaldos(conta: string, meses: Saldos): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpConciliacaoStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<CatalogosMovimento>;
  /** As linhas que já existem, entre estes códigos (para não regravar a marca de conciliação ao reimportar). */
  existentes(codigos: string[]): Promise<Set<string>>;
  gravarExtratos(linhas: LinhaExtrato[], uid: string): Promise<void>;
  transacao<T>(fn: (t: TransacaoConciliacao) => Promise<T>): Promise<T>;
}

const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export function createErpConciliacaoService(store: ErpConciliacaoStore, hoje = hojeBrasilia) {
  const autorizar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-financeiro')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  };
  const livre = async (t: TransacaoConciliacao, nome: 'conciliacoes' | 'movimentos') => {
    let n = (await t.lerContador(nome)) ?? NUMERACAO_INICIAL;
    for (let tentativas = 0; ; tentativas++) {
      if (tentativas > 50) throw new HttpsError('aborted', 'Não foi possível numerar.');
      const ocupado = nome === 'conciliacoes' ? await t.lerConciliacao(String(n)) : await t.lerMovimento(String(n));
      if (!ocupado) return n;
      n += 1;
    }
  };
  /** Lê e confere as linhas do extrato e os movimentos para conciliar (mesma conta, nenhum conciliado, linha não ignorada). */
  const lerLados = async (t: TransacaoConciliacao, extratos: string[], movimentos: string[]) => {
    const ex = await Promise.all(extratos.map((c) => t.lerExtrato(c)));
    const mv = await Promise.all(movimentos.map((c) => t.lerMovimento(c)));
    if (ex.some((x) => !x)) throw new HttpsError('not-found', 'Linha do extrato não encontrada.');
    if (mv.some((x) => !x)) throw new HttpsError('not-found', 'Lançamento não encontrado.');
    const linhas = ex as LinhaExtrato[], movs = mv as Movimento[];
    const conta = linhas[0]?.conta ?? movs[0]?.conta;
    if ([...linhas.map((x) => x.conta), ...movs.map((x) => x.conta)].some((c) => c !== conta)) throw new HttpsError('invalid-argument', 'Tudo precisa ser da mesma conta.');
    if (linhas.some((x) => x.conciliacao) || movs.some((x) => x.conciliacao)) throw new HttpsError('failed-precondition', 'Algum item já está conciliado. Atualize a tela.');
    if (linhas.some((x) => x.ignorado)) throw new HttpsError('failed-precondition', 'A linha do extrato está ignorada.');
    return { linhas, movs, conta };
  };
  const pedirLista = (v: unknown, rotulo: string, max: number) => {
    const lista = Array.isArray(v) ? (v as unknown[]).map(codigo).filter(Boolean) : [];
    if (lista.length > max) throw new HttpsError('invalid-argument', `Até ${max} ${rotulo} numa conciliação.`);
    if (new Set(lista).size !== lista.length) throw new HttpsError('invalid-argument', `${rotulo} repetidos.`);
    return lista;
  };

  /** Importa as transações do OFX: grava as novas e deixa as que já existem como estão (com a conciliação delas). */
  const importar = async (uid: string | undefined, data: unknown): Promise<{ novas: number; existentes: number; de: string; ate: string }> => {
    await autorizar(uid);
    const c = await store.catalogos();
    const p = conferirImportacao(data, new Set(c.contas.keys()), hoje());
    if (typeof p === 'string') throw new HttpsError('invalid-argument', p);
    const ids = idsDoExtrato(p.conta, p.linhas);
    const ja = await store.existentes(ids);
    const novas: LinhaExtrato[] = p.linhas.map((l, k) => ({ ...l, codigo: ids[k], conta: p.conta, conciliacao: null, ignorado: false }))
      .filter((l, k, todas) => !ja.has(l.codigo) && todas.findIndex((x) => x.codigo === l.codigo) === k);
    if (novas.length) await store.gravarExtratos(novas, uid!);
    const datas = p.linhas.map((l) => l.data).sort();
    return { novas: novas.length, existentes: p.linhas.length - novas.length, de: datas[0], ate: datas[datas.length - 1] };
  };

  /** Concilia linhas do extrato com movimentos da mesma conta, com as somas iguais. */
  const conciliar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    await autorizar(uid);
    const b = (data ?? {}) as AnyRecord;
    const extratos = pedirLista(b.extratos, 'linhas do extrato', 200), movimentos = pedirLista(b.movimentos, 'lançamentos', 200);
    if (!extratos.length || !movimentos.length) throw new HttpsError('invalid-argument', 'Escolha linhas do banco e lançamentos do sistema.');
    return store.transacao(async (t) => {
      const { linhas, movs, conta } = await lerLados(t, extratos, movimentos);
      const n = await livre(t, 'conciliacoes');
      const banco = r2(linhas.reduce((s, x) => s + x.valor, 0)), sistema = r2(movs.reduce((s, m) => s + comSinal(m), 0));
      if (Math.abs(banco - sistema) > 0.005) throw new HttpsError('invalid-argument', 'As somas do banco e do sistema precisam ser iguais.');
      const conc: Conciliacao = { codigo: String(n), conta, extratos, movimentos, valor: banco, tipo: 'manual', uid: uid! };
      t.gravarConciliacao(conc);
      for (const x of extratos) t.marcarExtrato(x, { conciliacao: conc.codigo });
      for (const m of movimentos) t.marcarMovimento(m, conc.codigo);
      t.gravarContador('conciliacoes', n + 1);
      t.gravarHistorico({ uid, colecao: 'erp-conciliacoes', codigo: conc.codigo, acao: 'inclusao', mudancas: { extratos: { depois: extratos }, movimentos: { depois: movimentos } } });
      return { codigo: conc.codigo };
    });
  };

  /** Lança no sistema a partir de uma linha do extrato (plano, centro, histórico) e já concilia os dois. */
  const conciliarLancando = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; movimento: string }> => {
    await autorizar(uid);
    const b = (data ?? {}) as AnyRecord;
    const id = codigo(b.extrato);
    if (!id) throw new HttpsError('invalid-argument', 'Escolha a linha do extrato.');
    const c = await store.catalogos();
    return store.transacao(async (t) => {
      const { linhas, conta } = await lerLados(t, [id], []);
      const x = linhas[0];
      const p = conferirMovimento({
        tipo: 'lancamento', conta, data: x.data, natureza: x.valor > 0 ? 'E' : 'S', valor: Math.abs(x.valor), historico: b.historico, documento: x.documento.slice(0, 30),
        plano: b.plano, centro: b.centro, subcentro: b.subcentro,
      }, c, hoje());
      if (typeof p === 'string') throw new HttpsError('invalid-argument', p);
      if (p.tipo !== 'lancamento') throw new HttpsError('invalid-argument', 'Lançamento inválido.');
      const nm = await livre(t, 'movimentos');
      const nc = await livre(t, 'conciliacoes');
      const saldos = await t.lerSaldos(conta);
      const conc: Conciliacao = { codigo: String(nc), conta, extratos: [id], movimentos: [String(nm)], valor: x.valor, tipo: 'lancamento', uid: uid! };
      const mov: Movimento = {
        codigo: String(nm), conta, empresa: c.contas.get(conta)?.empresa ?? '', data: p.data, natureza: p.natureza, valor: p.valor, historico: p.historico,
        documento: p.documento, pessoa: '', nomePessoa: '', origem: { tipo: 'lancamento', codigo: String(nm) }, baixas: [],
        rateio: [{ plano: p.plano, centro: p.centro, subcentro: p.subcentro, valor: p.valor }], juros: 0, multa: 0, desconto: 0, conciliacao: conc.codigo,
      };
      t.gravarMovimento(mov);
      t.gravarSaldos(conta, aplicarNoSaldo(saldos, p.data.slice(0, 7), p.natureza === 'E' ? p.valor : 0, p.natureza === 'S' ? p.valor : 0));
      t.gravarConciliacao(conc);
      t.marcarExtrato(id, { conciliacao: conc.codigo });
      t.gravarContador('movimentos', nm + 1);
      t.gravarContador('conciliacoes', nc + 1);
      t.gravarHistorico({ uid, colecao: 'erp-movimentos', codigo: mov.codigo, acao: 'inclusao', mudancas: { valor: { depois: mov.valor }, conta: { depois: conta }, extrato: { depois: id } } });
      t.gravarHistorico({ uid, colecao: 'erp-conciliacoes', codigo: conc.codigo, acao: 'inclusao', mudancas: { extratos: { depois: [id] }, movimentos: { depois: [mov.codigo] } } });
      return { codigo: conc.codigo, movimento: mov.codigo };
    });
  };

  /** Desfaz a conciliação: limpa as marcas dos dois lados (o lançamento criado a partir do extrato continua; exclua-o em Bancos/Caixa). */
  const desconciliar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    await autorizar(uid);
    const cod = codigo((data as AnyRecord | null)?.codigo);
    if (!/^\d+$/.test(cod)) throw new HttpsError('invalid-argument', 'Conciliação inválida.');
    return store.transacao(async (t) => {
      const conc = await t.lerConciliacao(cod);
      if (!conc) throw new HttpsError('not-found', `Não existe a conciliação ${cod}.`);
      const ex = await Promise.all(conc.extratos.map((c) => t.lerExtrato(c)));
      const mv = await Promise.all(conc.movimentos.map((c) => t.lerMovimento(c)));
      ex.forEach((x) => { if (x?.conciliacao === cod) t.marcarExtrato(x.codigo, { conciliacao: null }); });
      mv.forEach((m) => { if (m?.conciliacao === cod) t.marcarMovimento(m.codigo, null); });
      t.apagarConciliacao(cod);
      t.gravarHistorico({ uid, colecao: 'erp-conciliacoes', codigo: cod, acao: 'exclusao', mudancas: {}, antes: conc });
      return { codigo: cod };
    });
  };

  /** Marca (ou desmarca) a linha do extrato como ignorada: ela fica fora da conciliação e das pendências. */
  const ignorar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; ignorado: boolean }> => {
    await autorizar(uid);
    const b = (data ?? {}) as AnyRecord;
    const id = codigo(b.extrato);
    const valor = b.ignorar === true;
    return store.transacao(async (t) => {
      const x = await t.lerExtrato(id);
      if (!x) throw new HttpsError('not-found', 'Linha do extrato não encontrada.');
      if (x.conciliacao) throw new HttpsError('failed-precondition', 'A linha está conciliada: desfaça a conciliação antes.');
      t.marcarExtrato(id, { ignorado: valor });
      t.gravarHistorico({ uid, colecao: 'erp-extratos', codigo: id, acao: 'alteracao', mudancas: { ignorado: { antes: x.ignorado, depois: valor } } });
      return { codigo: id, ignorado: valor };
    });
  };

  return { importar, conciliar, conciliarLancando, desconciliar, ignorar };
}

const mapa = (itens: unknown) => new Map((Array.isArray(itens) ? (itens as Array<Record<string, string>>) : []).map((i) => [String(i.codigo), i]));
const lerCatalogo = async (nome: string) => (await db.collection('erp-catalogos').doc(nome).get()).get('itens');

const service = createErpConciliacaoService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const [contas, planos, centros, subcentros] = await Promise.all(['contas-bancarias', 'plano-contas', 'centros-custo', 'subcentros-custo'].map(lerCatalogo));
    return { contas: mapa(contas), planos: mapa(planos), centros: mapa(centros), subcentros: mapa(subcentros) };
  },
  async existentes(codigos) {
    const achados = new Set<string>();
    for (let i = 0; i < codigos.length; i += 300) {
      const docs = await db.getAll(...codigos.slice(i, i + 300).map((c) => db.collection('erp-extratos').doc(c)));
      for (const d of docs) if (d.exists) achados.add(d.id);
    }
    return achados;
  },
  async gravarExtratos(linhas, uid) {
    for (let i = 0; i < linhas.length; i += 400) {
      const lote = db.batch();
      for (const l of linhas.slice(i, i + 400)) lote.create(db.collection('erp-extratos').doc(l.codigo), { ...l, importadoPor: uid, importadoEm: FieldValue.serverTimestamp() });
      await lote.commit();
    }
  },
  async transacao(fn) {
    return db.runTransaction(async (tx) => {
      const ler = async <T>(colecao: string, id: string) => {
        const s = await tx.get(db.collection(colecao).doc(id));
        return s.exists ? (s.data() as T) : null;
      };
      const agora = () => FieldValue.serverTimestamp();
      return fn({
        lerExtrato: (c) => ler<LinhaExtrato>('erp-extratos', c),
        lerMovimento: (c) => ler<Movimento>('erp-movimentos', c),
        lerConciliacao: (c) => ler<Conciliacao>('erp-conciliacoes', c),
        async lerContador(nome) {
          const n = Number((await ler<AnyRecord>('erp-contadores', nome))?.proximo);
          return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
        },
        async lerSaldos(conta) {
          const meses = (await ler<AnyRecord>('erp-saldos', conta))?.meses;
          return meses && typeof meses === 'object' ? (meses as Saldos) : {};
        },
        marcarExtrato(c, campos) { tx.update(db.collection('erp-extratos').doc(c), campos); },
        marcarMovimento(c, conciliacao) { tx.update(db.collection('erp-movimentos').doc(c), { conciliacao }); },
        gravarMovimento(m) { tx.set(db.collection('erp-movimentos').doc(m.codigo), { ...m, criadoEm: agora() }); },
        gravarConciliacao(c) { tx.set(db.collection('erp-conciliacoes').doc(c.codigo), { ...c, quando: agora() }); },
        apagarConciliacao(c) { tx.delete(db.collection('erp-conciliacoes').doc(c)); },
        gravarContador(nome, proximo) { tx.set(db.collection('erp-contadores').doc(nome), { proximo }, { merge: true }); },
        gravarSaldos(conta, meses) { tx.set(db.collection('erp-saldos').doc(conta), { conta, meses, atualizadoEm: agora() }); },
        gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
      });
    });
  },
});

const opcoes = { region: 'southamerica-east1' as const };
export const erpExtratoImportar = onCall({ ...opcoes, timeoutSeconds: 120 }, (request) => service.importar(request.auth?.uid, request.data));
export const erpConciliar = onCall(opcoes, (request) => service.conciliar(request.auth?.uid, request.data));
export const erpConciliarLancando = onCall(opcoes, (request) => service.conciliarLancando(request.auth?.uid, request.data));
export const erpDesconciliar = onCall(opcoes, (request) => service.desconciliar(request.auth?.uid, request.data));
export const erpExtratoIgnorar = onCall(opcoes, (request) => service.ignorar(request.auth?.uid, request.data));

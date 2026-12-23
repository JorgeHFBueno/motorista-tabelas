import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import {
  abertosAtualizados, dataValida, MANTER_INDICE_ABERTOS, NUMERACAO_INICIAL, r2, repartir, situacaoFinanceira, type RateioTitulo, type Titulo,
} from './erpTitulos.js';

// Baixa e exclusão de baixa do ERP (Módulo 2 — Financeiro, parte 2; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Projeto do
// banco do Financeiro"). Uma baixa é um recibo: paga ou recebe, numa conta e numa data, um ou mais títulos da mesma empresa e do mesmo
// tipo. Numa transação só, a Function grava o recibo (erp-recibos), a baixa dentro de cada título (escolha A) com o saldo e a situação
// recalculados, UM movimento no banco/caixa pelo valor líquido do recibo (erp-movimentos; escolha B, a testar com o financeiro: o
// Elevor faz um por baixa e mais um para os juros e outro para o desconto), o saldo do mês da conta e dos meses seguintes (erp-saldos;
// escolha C), a lista dos abertos (escolha E) e o histórico. A exclusão desfaz o recibo inteiro, também numa transação; o movimento
// conciliado não sai. Recibo e movimento criados no ERP são numerados a partir de 1.000.000 (escolha D).
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

export type ItemRecibo = {
  titulo: string; numero: string; sequencia: number; parcelas: number; pessoa: string; nomePessoa: string; vencimento: string;
  valor: number; juros: number; multa: number; desconto: number; liquido: number;
};
export type Recibo = {
  codigo: string; tipo: 'P' | 'R'; empresa: string; conta: string; data: string; meio: string; historico: string;
  pessoas: string[]; titulos: string[]; baixas: ItemRecibo[]; valor: number; juros: number; multa: number; desconto: number; total: number;
  movimento: string; situacao: 'N';
};
export type Movimento = {
  codigo: string; conta: string; empresa: string; data: string; natureza: 'E' | 'S'; valor: number; historico: string; pessoa: string; nomePessoa: string;
  documento: string; origem: { tipo: 'recibo' | 'lancamento' | 'transferencia' | 'cheque' | 'adiantamento' | 'nota'; codigo: string }; baixas: Array<{ titulo: string; valor: number }>;
  rateio: RateioTitulo[]; juros: number; multa: number; desconto: number; conciliacao: unknown;
  /** Lançamento manual que abre a conta (parte 3). */
  saldoInicial?: boolean;
  /** Transferência (parte 3): a outra conta e o movimento do outro lado. */
  contrapartida?: { conta: string; movimento: string };
};
export type MesSaldo = { entradas: number; saidas: number; saldo: number };
export type Saldos = Record<string, MesSaldo>;

/**
 * Lança um valor no saldo da conta (escolha C): soma às entradas ou saídas do mês e corrige o saldo de fim de mês dele e de todos os
 * meses seguintes já registrados. O mês sem registro nasce com o saldo do último mês anterior. Valores negativos desfazem.
 */
export function aplicarNoSaldo(meses: Saldos, mes: string, entrada: number, saida: number): Saldos {
  const r: Saldos = structuredClone(meses);
  if (!r[mes]) {
    const anterior = Object.keys(r).filter((m) => m < mes).sort().pop();
    r[mes] = { entradas: 0, saidas: 0, saldo: anterior ? r[anterior].saldo : 0 };
  }
  r[mes].entradas = r2(r[mes].entradas + entrada);
  r[mes].saidas = r2(r[mes].saidas + saida);
  for (const m of Object.keys(r)) if (m >= mes) r[m].saldo = r2(r[m].saldo + entrada - saida);
  return r;
}

/** O rateio do movimento: o principal de cada baixa repartido como o rateio do título, somado por plano, centro e subcentro. */
export function rateioDoMovimento(partes: Array<{ valor: number; rateio: RateioTitulo[] }>): RateioTitulo[] {
  const soma = new Map<string, RateioTitulo>();
  for (const p of partes) {
    const valores = repartir(p.valor, p.rateio.map((l) => l.valor));
    p.rateio.forEach((l, i) => {
      const chave = `${l.plano}|${l.centro}|${l.subcentro}`;
      const atual = soma.get(chave) ?? { plano: l.plano, centro: l.centro, subcentro: l.subcentro, valor: 0 };
      atual.valor = r2(atual.valor + valores[i]);
      soma.set(chave, atual);
    });
  }
  return [...soma.values()].filter((l) => l.valor > 0);
}

/**
 * Os planos de contas dos encargos da baixa (2026-12-14), os mesmos que o Elevor lança: JUROS PAGOS A FORNECEDORES (226) e DESCONTOS
 * OBTIDOS (215) no título a pagar; JUROS RECEBIDOS DE CLIENTES (216) e DESCONTOS CONCEDIDOS (222) no a receber. A multa vai com os juros.
 */
export const PLANOS_ENCARGOS = { P: { acrescimo: '226', desconto: '215' }, R: { acrescimo: '216', desconto: '222' } } as const;
/** As linhas dos encargos no rateio do movimento, nos centros do título; o desconto é negativo, e o rateio soma o líquido do recibo. */
export function rateioDosEncargos(tipo: 'P' | 'R', partes: Array<{ juros: number; multa: number; desconto: number; rateio: RateioTitulo[] }>): RateioTitulo[] {
  const noPlano = (plano: string, valor: (p: (typeof partes)[number]) => number) =>
    rateioDoMovimento(partes.filter((p) => valor(p) > 0).map((p) => ({ valor: valor(p), rateio: p.rateio.map((l) => ({ ...l, plano })) })));
  return [
    ...noPlano(PLANOS_ENCARGOS[tipo].acrescimo, (p) => r2(p.juros + p.multa)),
    ...noPlano(PLANOS_ENCARGOS[tipo].desconto, (p) => p.desconto).map((l) => ({ ...l, valor: -l.valor })),
  ];
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max + 1) : '');
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? r2(v) : typeof v === 'string' && v.trim() ? r2(Number(v.replace(/\./g, '').replace(',', '.'))) : NaN);
const codigo = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

type Pedido = { conta: string; data: string; meio: string; historico: string; itens: Array<{ titulo: string; valor: number; juros: number; multa: number; desconto: number }> };

/** Confere o pedido de baixa (sem os títulos, que a transação lê); devolve o pedido ou a mensagem do primeiro problema. */
export function conferirBaixa(bruto: unknown, c: { contas: Map<string, Item>; meios: Map<string, Item> }, hoje: string): Pedido | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Baixa inválida.';
  const b = bruto as AnyRecord;
  const p: Pedido = {
    conta: codigo(b.conta), data: codigo(b.data), meio: codigo(b.meio), historico: texto(b.historico, 200),
    itens: Array.isArray(b.itens) ? (b.itens as AnyRecord[]).map((i) => ({
      titulo: codigo(i?.titulo), valor: numero(i?.valor), juros: numero(i?.juros ?? 0), multa: numero(i?.multa ?? 0), desconto: numero(i?.desconto ?? 0),
    })) : [],
  };
  if (!c.contas.has(p.conta)) return 'Escolha a conta (banco ou caixa).';
  if (!dataValida(p.data)) return 'Data inválida.';
  if (p.data > hoje) return 'A data da baixa não pode ser depois de hoje.';
  if (p.meio && !c.meios.has(p.meio)) return 'Meio de pagamento desconhecido.';
  if (p.historico.length > 200) return 'Histórico: até 200 letras.';
  if (!p.itens.length) return 'Marque ao menos um título.';
  if (p.itens.length > 100) return 'Até 100 títulos num recibo.';
  if (new Set(p.itens.map((i) => i.titulo)).size !== p.itens.length) return 'O mesmo título está duas vezes.';
  for (const i of p.itens) {
    if (!/^\d+$/.test(i.titulo)) return 'Título inválido.';
    if (!(i.valor > 0)) return `Informe o valor do título ${i.titulo}.`;
    for (const [rotulo, v] of [['Juros', i.juros], ['Multa', i.multa], ['Descontos', i.desconto]] as const) {
      if (!(v >= 0) || v > 999_999_999) return `${rotulo} do título ${i.titulo}: um valor de 0 para cima.`;
    }
    if (r2(i.valor + i.juros + i.multa - i.desconto) < 0) return `O desconto do título ${i.titulo} passa do valor pago.`;
  }
  return p;
}

export interface TransacaoBaixas {
  lerTitulo(codigo: string): Promise<Titulo | null>;
  lerRecibo(codigo: string): Promise<Recibo | null>;
  lerMovimento(codigo: string): Promise<Movimento | null>;
  lerContador(nome: 'recibos' | 'movimentos'): Promise<number | null>;
  lerSaldos(conta: string): Promise<Saldos>;
  lerAbertos(tipo: 'P' | 'R'): Promise<AnyRecord[]>;
  gravarTitulo(t: Titulo): void;
  gravarRecibo(r: Recibo): void;
  apagarRecibo(codigo: string): void;
  gravarMovimento(m: Movimento): void;
  apagarMovimento(codigo: string): void;
  gravarContador(nome: 'recibos' | 'movimentos', proximo: number): void;
  gravarSaldos(conta: string, meses: Saldos): void;
  gravarAbertos(tipo: 'P' | 'R', itens: AnyRecord[]): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpBaixasStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<{ contas: Map<string, Item>; meios: Map<string, Item> }>;
  transacao<T>(fn: (t: TransacaoBaixas) => Promise<T>): Promise<T>;
}

const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export function createErpBaixasService(store: ErpBaixasStore, hoje = hojeBrasilia) {
  const autorizar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-financeiro')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  };

  /** O próximo código livre do contador (a partir de 1.000.000), conferindo que o documento não existe. */
  const proximoLivre = async (t: TransacaoBaixas, nome: 'recibos' | 'movimentos') => {
    let n = (await t.lerContador(nome)) ?? NUMERACAO_INICIAL;
    for (let tentativas = 0; ; tentativas++) {
      if (tentativas > 50) throw new HttpsError('aborted', 'Não foi possível numerar o lançamento.');
      const ocupado = nome === 'recibos' ? await t.lerRecibo(String(n)) : await t.lerMovimento(String(n));
      if (!ocupado) return n;
      n += 1;
    }
  };

  /** Baixa: um recibo pagando ou recebendo os títulos, com o movimento, os saldos e a lista dos abertos, numa transação. */
  const baixar = async (uid: string | undefined, data: unknown): Promise<{ recibo: string; movimento: string; total: number }> => {
    await autorizar(uid);
    const c = await store.catalogos();
    const p = conferirBaixa(data, c, hoje());
    if (typeof p === 'string') throw new HttpsError('invalid-argument', p);

    return store.transacao(async (t) => {
      const titulos = await Promise.all(p.itens.map((i) => t.lerTitulo(i.titulo)));
      const faltando = p.itens.find((_, k) => !titulos[k]);
      if (faltando) throw new HttpsError('not-found', `Não existe o título ${faltando.titulo}.`);
      const lidos = titulos as Titulo[];
      const tipo = lidos[0].tipo;
      const empresa = lidos[0].empresa;
      if (lidos.some((x) => x.tipo !== tipo)) throw new HttpsError('invalid-argument', 'Um recibo paga só títulos a pagar ou só títulos a receber.');
      if (lidos.some((x) => x.empresa !== empresa)) throw new HttpsError('invalid-argument', 'Um recibo baixa títulos de uma empresa só.');
      const recibo = await proximoLivre(t, 'recibos');
      const movimento = await proximoLivre(t, 'movimentos');
      const saldos = await t.lerSaldos(p.conta);
      const abertos = MANTER_INDICE_ABERTOS ? await t.lerAbertos(tipo) : null;

      const itens: ItemRecibo[] = p.itens.map((i, k) => {
        const x = lidos[k];
        const rotulo = `${x.numero}/${x.sequencia}`;
        if (x.cancelamento) throw new HttpsError('failed-precondition', `O título ${rotulo} está cancelado.`);
        if (!(x.saldo > 0.005)) throw new HttpsError('failed-precondition', `O título ${rotulo} já está baixado.`);
        if (i.valor > x.saldo + 0.005) throw new HttpsError('invalid-argument', `O valor do título ${rotulo} passa do saldo (${x.saldo.toFixed(2).replace('.', ',')}).`);
        return {
          titulo: x.codigo, numero: x.numero, sequencia: x.sequencia, parcelas: x.parcelas, pessoa: x.pessoa, nomePessoa: x.nomePessoa, vencimento: x.vencimento,
          valor: i.valor, juros: i.juros, multa: i.multa, desconto: i.desconto, liquido: r2(i.valor + i.juros + i.multa - i.desconto),
        };
      });
      const soma = (campo: 'valor' | 'juros' | 'multa' | 'desconto' | 'liquido') => r2(itens.reduce((s, i) => s + i[campo], 0));
      const total = soma('liquido');
      if (!(total > 0)) throw new HttpsError('invalid-argument', 'O total do recibo precisa ser maior que zero.');
      const pessoas = [...new Set(itens.map((i) => i.pessoa))];
      const umaPessoa = pessoas.length === 1;
      const documentos = itens.map((i) => `${i.numero}/${i.sequencia}`).join(', ');
      const historico = p.historico || `${tipo === 'R' ? 'Recebimento' : 'Pagamento'} ${documentos}${umaPessoa ? ` - ${itens[0].nomePessoa}` : ''}`.slice(0, 200);

      const rec: Recibo = {
        codigo: String(recibo), tipo, empresa, conta: p.conta, data: p.data, meio: p.meio, historico, pessoas, titulos: itens.map((i) => i.titulo), baixas: itens,
        valor: soma('valor'), juros: soma('juros'), multa: soma('multa'), desconto: soma('desconto'), total, movimento: String(movimento), situacao: 'N',
      };
      const mov: Movimento = {
        codigo: String(movimento), conta: p.conta, empresa, data: p.data, natureza: tipo === 'R' ? 'E' : 'S', valor: total, historico,
        pessoa: umaPessoa ? pessoas[0] : '', nomePessoa: umaPessoa ? itens[0].nomePessoa : '', documento: `Recibo ${recibo}`,
        origem: { tipo: 'recibo', codigo: String(recibo) }, baixas: itens.map((i) => ({ titulo: i.titulo, valor: i.liquido })),
        rateio: [
          ...rateioDoMovimento(itens.map((i, k) => ({ valor: i.valor, rateio: lidos[k].rateio }))),
          ...rateioDosEncargos(tipo, itens.map((i, k) => ({ juros: i.juros, multa: i.multa, desconto: i.desconto, rateio: lidos[k].rateio }))),
        ],
        juros: rec.juros, multa: rec.multa, desconto: rec.desconto, conciliacao: null,
      };
      const depois = lidos.map((x, k): Titulo => {
        const i = itens[k];
        const novo: Titulo = {
          ...x, baixas: [...x.baixas, { recibo: rec.codigo, data: p.data, conta: p.conta, valor: i.valor, juros: i.juros, multa: i.multa, desconto: i.desconto }],
          saldo: r2(x.saldo - i.valor),
        };
        novo.situacaoFinanceira = situacaoFinanceira(novo);
        return novo;
      });

      for (const [k, x] of depois.entries()) {
        t.gravarTitulo(x);
        t.gravarHistorico({ uid, colecao: 'erp-titulos', codigo: x.codigo, acao: 'baixa', mudancas: {
          baixas: { depois: { recibo: rec.codigo, valor: itens[k].valor } }, saldo: { antes: lidos[k].saldo, depois: x.saldo },
          situacaoFinanceira: { antes: lidos[k].situacaoFinanceira, depois: x.situacaoFinanceira },
        } });
      }
      t.gravarRecibo(rec);
      t.gravarHistorico({ uid, colecao: 'erp-recibos', codigo: rec.codigo, acao: 'inclusao', mudancas: { total: { depois: total }, titulos: { depois: rec.titulos } } });
      t.gravarMovimento(mov);
      t.gravarHistorico({ uid, colecao: 'erp-movimentos', codigo: mov.codigo, acao: 'inclusao', mudancas: { valor: { depois: total }, conta: { depois: p.conta } } });
      t.gravarContador('recibos', recibo + 1);
      t.gravarContador('movimentos', movimento + 1);
      const mes = p.data.slice(0, 7);
      t.gravarSaldos(p.conta, aplicarNoSaldo(saldos, mes, mov.natureza === 'E' ? total : 0, mov.natureza === 'S' ? total : 0));
      if (abertos) t.gravarAbertos(tipo, abertosAtualizados(abertos, depois.map((x) => ({ codigo: x.codigo, titulo: x }))));
      return { recibo: rec.codigo, movimento: mov.codigo, total };
    });
  };

  /** Exclusão de baixa: desfaz o recibo inteiro (as baixas nos títulos, o movimento e os saldos); o movimento conciliado não sai. */
  const excluir = async (uid: string | undefined, data: unknown): Promise<{ recibo: string; titulos: string[] }> => {
    await autorizar(uid);
    const cod = codigo((data as AnyRecord | null)?.recibo);
    if (!/^\d+$/.test(cod)) throw new HttpsError('invalid-argument', 'Recibo inválido.');
    return store.transacao(async (t) => {
      const rec = await t.lerRecibo(cod);
      if (!rec) throw new HttpsError('not-found', `Não existe o recibo ${cod}.`);
      const mov = rec.movimento ? await t.lerMovimento(rec.movimento) : null;
      const titulos = await Promise.all(rec.titulos.map((c) => t.lerTitulo(c)));
      const saldos = mov ? await t.lerSaldos(mov.conta) : null;
      const abertos = MANTER_INDICE_ABERTOS ? await t.lerAbertos(rec.tipo) : null;
      if (mov?.conciliacao) throw new HttpsError('failed-precondition', 'O pagamento está conciliado com o extrato: desfaça a conciliação antes.');

      const depois = titulos.filter((x): x is Titulo => Boolean(x)).map((x) => {
        const baixas = x.baixas.filter((b) => b.recibo !== cod);
        const novo: Titulo = { ...x, baixas, saldo: r2(x.valor - baixas.reduce((s, b) => s + b.valor, 0)) };
        novo.situacaoFinanceira = situacaoFinanceira(novo);
        return { antes: x, novo };
      });
      for (const { antes, novo } of depois) {
        t.gravarTitulo(novo);
        t.gravarHistorico({ uid, colecao: 'erp-titulos', codigo: novo.codigo, acao: 'exclusao-baixa', mudancas: {
          baixas: { antes: { recibo: cod } }, saldo: { antes: antes.saldo, depois: novo.saldo },
          situacaoFinanceira: { antes: antes.situacaoFinanceira, depois: novo.situacaoFinanceira },
        } });
      }
      t.apagarRecibo(cod);
      t.gravarHistorico({ uid, colecao: 'erp-recibos', codigo: cod, acao: 'exclusao', mudancas: {}, antes: rec });
      if (mov && saldos) {
        t.apagarMovimento(mov.codigo);
        t.gravarHistorico({ uid, colecao: 'erp-movimentos', codigo: mov.codigo, acao: 'exclusao', mudancas: {}, antes: mov });
        t.gravarSaldos(mov.conta, aplicarNoSaldo(saldos, mov.data.slice(0, 7), mov.natureza === 'E' ? -mov.valor : 0, mov.natureza === 'S' ? -mov.valor : 0));
      }
      if (abertos) t.gravarAbertos(rec.tipo, abertosAtualizados(abertos, depois.map(({ novo }) => ({ codigo: novo.codigo, titulo: novo }))));
      return { recibo: cod, titulos: depois.map(({ novo }) => novo.codigo) };
    });
  };

  return { baixar, excluir };
}

const mapa = (itens: unknown) => new Map((Array.isArray(itens) ? (itens as Item[]) : []).map((i) => [String(i.codigo), i]));
const lerCatalogo = async (nome: string) => (await db.collection('erp-catalogos').doc(nome).get()).get('itens');

const service = createErpBaixasService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const [contas, meios] = await Promise.all(['contas-bancarias', 'meios-pagamento'].map(lerCatalogo));
    return { contas: mapa(contas), meios: mapa(meios) };
  },
  async transacao(fn) {
    return db.runTransaction(async (tx) => {
      const ler = async <T>(colecao: string, id: string) => {
        const s = await tx.get(db.collection(colecao).doc(id));
        return s.exists ? (s.data() as T) : null;
      };
      const agora = () => FieldValue.serverTimestamp();
      return fn({
        lerTitulo: (c) => ler<Titulo>('erp-titulos', c),
        lerRecibo: (c) => ler<Recibo>('erp-recibos', c),
        lerMovimento: (c) => ler<Movimento>('erp-movimentos', c),
        async lerContador(nome) {
          const n = Number((await ler<AnyRecord>('erp-contadores', nome))?.proximo);
          return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
        },
        async lerSaldos(conta) {
          const meses = (await ler<AnyRecord>('erp-saldos', conta))?.meses;
          return meses && typeof meses === 'object' ? (meses as Saldos) : {};
        },
        async lerAbertos(tipo) {
          const itens = (await ler<AnyRecord>('erp-indices', `titulos-abertos-${tipo}`))?.itens;
          return Array.isArray(itens) ? (itens as AnyRecord[]) : [];
        },
        gravarTitulo(t) { tx.set(db.collection('erp-titulos').doc(t.codigo), { ...t, atualizadoEm: agora() }, { merge: true }); },
        gravarRecibo(r) { tx.set(db.collection('erp-recibos').doc(r.codigo), { ...r, criadoEm: agora() }); },
        apagarRecibo(c) { tx.delete(db.collection('erp-recibos').doc(c)); },
        gravarMovimento(m) { tx.set(db.collection('erp-movimentos').doc(m.codigo), { ...m, criadoEm: agora() }); },
        apagarMovimento(c) { tx.delete(db.collection('erp-movimentos').doc(c)); },
        gravarContador(nome, proximo) { tx.set(db.collection('erp-contadores').doc(nome), { proximo }, { merge: true }); },
        gravarSaldos(conta, meses) { tx.set(db.collection('erp-saldos').doc(conta), { conta, meses, atualizadoEm: agora() }); },
        gravarAbertos(tipo, itens) { tx.set(db.collection('erp-indices').doc(`titulos-abertos-${tipo}`), { itens }); },
        gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
      });
    });
  },
});

export const erpBaixar = onCall({ region: 'southamerica-east1' }, (request) => service.baixar(request.auth?.uid, request.data));
export const erpBaixaExcluir = onCall({ region: 'southamerica-east1' }, (request) => service.excluir(request.auth?.uid, request.data));

import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';

// Títulos do ERP (Contas a Pagar/Receber; erp-titulos/{codigo}), pela ficha de /erp/titulos/:codigo. Módulo 2 — Financeiro, parte 1
// (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Projeto do banco do Financeiro"). O cliente não grava a coleção (Rules):
// estas Functions conferem adm2 e o título contra os catálogos reais e gravam numa transação o título (ou as parcelas da condição de
// pagamento), o histórico (erp-historico) e, num passo à parte que se desliga (escolha E, que o financeiro ainda vai aprovar), a lista
// dos títulos em aberto (erp-indices/titulos-abertos-P e -R). As baixas ficam dentro do título (escolha A) e entram na parte 2.
// O título criado no ERP é numerado a partir de 1.000.000 (escolha D; erp-contadores/titulos), para não cruzar com o Elevor.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

export const NUMERACAO_INICIAL = 1_000_000;
/** Escolha E: manter a lista pronta dos títulos em aberto. Desligada, a tela usa a consulta comum (situacaoFinanceira). */
export const MANTER_INDICE_ABERTOS = true;

export type RateioTitulo = { plano: string; centro: string; subcentro: string; valor: number };
/** Uma baixa dentro do título (escolha A): o recibo que a fez, a data, a conta e os valores (o principal abate o saldo). */
export type BaixaTitulo = { recibo: string; data: string; conta: string; valor: number; juros: number; multa: number; desconto: number };
export type Titulo = {
  codigo: string; tipo: 'P' | 'R'; empresa: string; pessoa: string; nomePessoa: string; numero: string; sequencia: number; parcelas: number; grupo: string;
  tipoDocumento: string; situacao: string; emissao: string; vencimento: string; programacao: string; valor: number; historico: string;
  linhaDigitavel: string; banco: string; meio: string; condicao: string; descontoPontualidade: number; multa: number; juros: number; competencia: string;
  referencia: { tipo: string; numero: string }; rateio: RateioTitulo[]; baixas: BaixaTitulo[]; saldo: number;
  situacaoFinanceira: 'aberto' | 'parcial' | 'baixado' | 'cancelado'; cancelamento: { motivo: string; quando: string; uid: string } | null;
};

/** Os catálogos que o título usa, pelo código. */
export type CatalogosTitulo = {
  empresas: Map<string, Item>; tiposDocumento: Map<string, Item>; situacoes: Map<string, Item>; contas: Map<string, Item>; meios: Map<string, Item>;
  condicoes: Map<string, Item>; planos: Map<string, Item>; centros: Map<string, Item>; subcentros: Map<string, Item>;
};

export const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const dataValida = (d: string) => {
  const dia = new Date(`${d}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(dia.getTime()) && dia.toISOString().slice(0, 10) === d && d >= '2000-01-01' && d <= '2100-12-31';
};
const maisDias = (dia: string, dias: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max + 1) : '');
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? r2(v) : typeof v === 'string' && v.trim() ? r2(Number(v.replace(/\./g, '').replace(',', '.'))) : 0);
const codigo = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** A situação financeira pelo saldo (o cancelado não tem saldo). */
export function situacaoFinanceira(t: Pick<Titulo, 'valor' | 'saldo' | 'cancelamento'>): Titulo['situacaoFinanceira'] {
  if (t.cancelamento) return 'cancelado';
  if (t.saldo <= 0.005) return 'baixado';
  return t.saldo < t.valor - 0.005 ? 'parcial' : 'aberto';
}

/** Os dias de cada parcela pela condição: a lista ('7/15/21', um por parcela) ou o intervalo vezes a parcela ('30' em 3 = 30, 60, 90). */
export function diasDaCondicao(condicao: Item): number[] | null {
  const n = Number(condicao.parcelas);
  if (!Number.isInteger(n) || n < 1 || !/^\d+(\/\d+)*$/.test(condicao.intervalo ?? '')) return null;
  const dias = condicao.intervalo.split('/').map(Number);
  if (dias.length === 1) return Array.from({ length: n }, (_, k) => dias[0] * (k + 1));
  return dias.length === n ? dias : null;
}

/** Reparte um valor em partes (pesos), em centavos; a última leva a diferença. */
export function repartir(total: number, pesos: number[]): number[] {
  const soma = pesos.reduce((s, p) => s + p, 0);
  if (!soma) return pesos.map(() => 0);
  const partes = pesos.map((p) => Math.floor(((total * p) / soma) * 100) / 100);
  partes[partes.length - 1] = r2(total - partes.slice(0, -1).reduce((s, p) => s + p, 0));
  return partes;
}

/** As parcelas pela condição: vencimento, valor (iguais, a última com a diferença) e o rateio de cada uma, na mesma proporção. */
export function parcelasDaCondicao(condicao: Item, valor: number, emissao: string, rateio: RateioTitulo[]) {
  const dias = diasDaCondicao(condicao);
  if (!dias) return null;
  const valores = repartir(valor, dias.map(() => 1));
  return dias.map((d, k) => {
    const valoresRateio = repartir(valores[k], rateio.map((l) => l.valor));
    return { vencimento: maisDias(emissao, d), valor: valores[k], rateio: rateio.map((l, i) => ({ ...l, valor: valoresRateio[i] })) };
  });
}

type Entrada = Omit<Titulo, 'codigo' | 'nomePessoa' | 'sequencia' | 'parcelas' | 'grupo' | 'baixas' | 'saldo' | 'situacaoFinanceira' | 'cancelamento'>;

/** Confere e normaliza o título contra os catálogos; devolve o título ou a mensagem do primeiro problema. */
export function conferirTitulo(bruto: unknown, c: CatalogosTitulo, novo: boolean): Entrada | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Título inválido.';
  const b = bruto as AnyRecord;
  const tipo = b.tipo;
  if (tipo !== 'P' && tipo !== 'R') return 'Tipo: P (pagar) ou R (receber).';
  const t: Entrada = {
    tipo, empresa: codigo(b.empresa), pessoa: codigo(b.pessoa), numero: texto(b.numero, 20).toUpperCase(), tipoDocumento: codigo(b.tipoDocumento),
    situacao: codigo(b.situacao), emissao: codigo(b.emissao), vencimento: codigo(b.vencimento), programacao: codigo(b.programacao), valor: numero(b.valor),
    historico: texto(b.historico, 200), linhaDigitavel: codigo(b.linhaDigitavel).replace(/\D/g, ''), banco: codigo(b.banco), meio: codigo(b.meio),
    condicao: novo ? codigo(b.condicao) : '', descontoPontualidade: numero(b.descontoPontualidade), multa: numero(b.multa), juros: numero(b.juros),
    competencia: codigo(b.competencia),
    referencia: { tipo: codigo((b.referencia as AnyRecord | undefined)?.tipo), numero: texto((b.referencia as AnyRecord | undefined)?.numero, 20) },
    rateio: Array.isArray(b.rateio) ? (b.rateio as AnyRecord[]).map((l) => ({
      plano: codigo(l?.plano), centro: codigo(l?.centro), subcentro: codigo(l?.subcentro), valor: numero(l?.valor),
    })) : [],
  };
  if (!c.empresas.has(t.empresa)) return 'Escolha a empresa.';
  if (!/^\d+$/.test(t.pessoa)) return 'Escolha o cliente/fornecedor.';
  if (!t.numero) return 'Informe o número do título.';
  if (t.numero.length > 20) return 'Número do título: até 20 letras.';
  const doc = c.tiposDocumento.get(t.tipoDocumento);
  if (!doc) return 'Escolha o tipo de documento.';
  if (doc.tipo && doc.tipo !== t.tipo) return `O tipo de documento ${doc.descricao} é de títulos a ${doc.tipo === 'P' ? 'pagar' : 'receber'}.`;
  if (!c.situacoes.has(t.situacao)) return 'Escolha a situação.';
  if (!dataValida(t.emissao)) return 'Data de emissão inválida.';
  if (t.condicao) {
    if (!c.condicoes.has(t.condicao)) return 'Condição de pagamento desconhecida.';
  } else {
    if (!dataValida(t.vencimento)) return 'Informe o vencimento (ou a condição de pagamento).';
    if (t.vencimento < t.emissao) return 'O vencimento não pode ser antes da emissão.';
  }
  if (t.programacao && !dataValida(t.programacao)) return 'Data de programação inválida.';
  if (!(t.valor > 0) || t.valor > 999_999_999) return 'Informe o valor do documento.';
  if (t.historico.length > 200) return 'Histórico: até 200 letras.';
  if (t.linhaDigitavel.length > 48) return 'Linha digitável: até 48 números.';
  if (t.banco && !c.contas.has(t.banco)) return 'Banco desconhecido.';
  if (t.meio && !c.meios.has(t.meio)) return 'Meio de pagamento desconhecido.';
  for (const [rotulo, v] of [['Desconto pontualidade', t.descontoPontualidade], ['Multa', t.multa], ['Juros', t.juros]] as const) {
    if (v < 0 || v > 999_999_999) return `${rotulo}: um valor de 0 para cima.`;
  }
  if (t.competencia && !/^\d{4}-(0[1-9]|1[0-2])$/.test(t.competencia)) return 'Competência: o mês (AAAA-MM).';
  if (t.referencia.tipo && !['NF', 'CTe', 'CTeOS'].includes(t.referencia.tipo)) return 'Referenciar: NF, CTe ou CTeOS.';
  if (!t.referencia.numero) t.referencia.tipo = '';
  if (!t.rateio.length) return 'Escolha o plano de contas.';
  if (t.rateio.length > 50) return 'Rateio: até 50 linhas.';
  for (const [i, l] of t.rateio.entries()) {
    const linha = t.rateio.length > 1 ? `Linha ${i + 1} do rateio: ` : '';
    const plano = c.planos.get(l.plano);
    if (!plano) return `${linha}escolha o plano de contas.`;
    if (plano.analitica !== '1') return `${linha}o plano de contas precisa ser uma conta analítica.`;
    if (l.centro) {
      const centro = c.centros.get(l.centro);
      if (!centro) return `${linha}centro de custo desconhecido.`;
      if (l.subcentro && !(centro.subcentros ?? '').split(',').includes(l.subcentro)) return `${linha}o subcentro não é do centro ${centro.descricao}.`;
    } else if (l.subcentro) return `${linha}escolha o centro de custo do subcentro.`;
    if (l.subcentro && !c.subcentros.has(l.subcentro)) return `${linha}subcentro desconhecido.`;
    if (!(l.valor > 0)) return `${linha}informe o valor.`;
  }
  if (Math.abs(r2(t.rateio.reduce((s, l) => s + l.valor, 0)) - t.valor) > 0.005) return 'Os centros de custo não somam o valor do documento.';
  return t;
}

/** A entrada do título na lista dos abertos (o que a consulta mostra). */
export const entradaAberto = (t: Titulo) => ({
  codigo: t.codigo, empresa: t.empresa, pessoa: t.pessoa, nomePessoa: t.nomePessoa, numero: t.numero, sequencia: t.sequencia, parcelas: t.parcelas,
  tipoDocumento: t.tipoDocumento, situacao: t.situacao, emissao: t.emissao, vencimento: t.vencimento, programacao: t.programacao, valor: t.valor, saldo: t.saldo,
  banco: t.banco, planos: [...new Set(t.rateio.map((l) => l.plano))], centros: [...new Set(t.rateio.map((l) => l.centro).filter(Boolean))],
  historico: t.historico.slice(0, 80), situacaoFinanceira: t.situacaoFinanceira,
});

/** O que mudou: campo → { antes, depois } (na inclusão, só o depois). */
function mudancas(antes: AnyRecord | null, depois: AnyRecord): Record<string, AnyRecord> {
  const r: Record<string, AnyRecord> = {};
  for (const [campo, valor] of Object.entries(depois)) {
    const anterior = antes?.[campo];
    if (JSON.stringify(anterior ?? null) !== JSON.stringify(valor ?? null)) r[campo] = antes ? { antes: anterior ?? null, depois: valor } : { depois: valor };
  }
  return r;
}

export interface TransacaoTitulos {
  lerTitulo(codigo: string): Promise<Titulo | null>;
  lerContador(): Promise<number | null>;
  lerAbertos(tipo: 'P' | 'R'): Promise<AnyRecord[]>;
  gravarTitulo(t: Titulo, novo: boolean): void;
  apagarTitulo(codigo: string): void;
  gravarContador(proximo: number): void;
  gravarAbertos(tipo: 'P' | 'R', itens: AnyRecord[]): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpTitulosStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<CatalogosTitulo>;
  nomePessoa(codigo: string): Promise<string | null>;
  transacao<T>(fn: (t: TransacaoTitulos) => Promise<T>): Promise<T>;
}

/**
 * A lista dos abertos (escolha E, passo à parte): `lerAbertos` lê no começo da transação (o Firestore pede todas as leituras antes das
 * gravações) e `gravarAbertos` põe o título no lugar (ou tira, se baixado, cancelado ou excluído).
 */
async function lerAbertos(t: TransacaoTitulos, tipo: 'P' | 'R'): Promise<AnyRecord[] | null> {
  return MANTER_INDICE_ABERTOS ? t.lerAbertos(tipo) : null;
}
/** A lista dos abertos com estes títulos no lugar (tirados, se baixados, cancelados ou excluídos), em ordem de vencimento. */
export function abertosAtualizados(atuais: AnyRecord[], titulos: Array<{ codigo: string; titulo: Titulo | null }>): AnyRecord[] {
  const codigos = new Set(titulos.map((x) => x.codigo));
  const itens = atuais.filter((i) => !codigos.has(String(i.codigo)));
  for (const x of titulos) {
    if (x.titulo && (x.titulo.situacaoFinanceira === 'aberto' || x.titulo.situacaoFinanceira === 'parcial')) itens.push(entradaAberto(x.titulo));
  }
  return itens.sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)) || Number(a.codigo) - Number(b.codigo));
}
function gravarAbertos(t: TransacaoTitulos, tipo: 'P' | 'R', atuais: AnyRecord[] | null, titulos: Array<{ codigo: string; titulo: Titulo | null }>) {
  if (atuais) t.gravarAbertos(tipo, abertosAtualizados(atuais, titulos));
}

const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export function createErpTitulosService(store: ErpTitulosStore, hoje = hojeBrasilia) {
  const autorizar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-financeiro')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  };
  const pedirCodigo = (v: unknown) => {
    if (typeof v !== 'string' || !/^\d+$/.test(v)) throw new HttpsError('invalid-argument', 'Código inválido.');
    return v;
  };

  /** Grava um título: o novo (com a condição, uma parcela por vencimento) ou a alteração (sem mexer no que as baixas prendem). */
  const gravar = async (uid: string | undefined, data: unknown): Promise<{ codigos: string[] }> => {
    await autorizar(uid);
    const { codigo: pedido, titulo: bruto } = (data ?? {}) as AnyRecord;
    const novo = pedido === undefined || pedido === null || pedido === '';
    if (!novo) pedirCodigo(pedido);
    const c = await store.catalogos();
    const entrada = conferirTitulo(bruto, c, novo);
    if (typeof entrada === 'string') throw new HttpsError('invalid-argument', entrada);
    const nomePessoa = await store.nomePessoa(entrada.pessoa);
    if (nomePessoa === null) throw new HttpsError('invalid-argument', `Não existe a pessoa ${entrada.pessoa}.`);
    const condicao = entrada.condicao ? c.condicoes.get(entrada.condicao)! : null;
    const parcelas = condicao ? parcelasDaCondicao(condicao, entrada.valor, entrada.emissao, entrada.rateio) : null;
    if (condicao && !parcelas) throw new HttpsError('invalid-argument', 'A condição de pagamento não tem os dias das parcelas.');

    return store.transacao(async (t) => {
      if (novo) {
        const lista = parcelas ?? [{ vencimento: entrada.vencimento, valor: entrada.valor, rateio: entrada.rateio }];
        let proximo = (await t.lerContador()) ?? NUMERACAO_INICIAL;
        const abertos = await lerAbertos(t, entrada.tipo);
        const codigos: string[] = [];
        for (let k = 0; k < lista.length; k++) {
          for (let tentativas = 0; ; tentativas++) {
            if (tentativas > 50) throw new HttpsError('aborted', 'Não foi possível dar um código ao título.');
            const livre = !(await t.lerTitulo(String(proximo)));
            proximo += 1;
            if (livre) break;
          }
          codigos.push(String(proximo - 1));
        }
        const gravados = lista.map((p, k): Titulo => {
          const titulo: Titulo = {
            ...entrada, codigo: codigos[k], nomePessoa, sequencia: k + 1, parcelas: lista.length, grupo: codigos[0], vencimento: p.vencimento,
            programacao: lista.length > 1 ? '' : entrada.programacao, valor: p.valor, rateio: p.rateio, baixas: [], saldo: p.valor,
            situacaoFinanceira: 'aberto', cancelamento: null,
          };
          return titulo;
        });
        for (const g of gravados) {
          t.gravarTitulo(g, true);
          t.gravarHistorico({ uid, colecao: 'erp-titulos', codigo: g.codigo, acao: 'inclusao', mudancas: mudancas(null, g as unknown as AnyRecord) });
        }
        t.gravarContador(proximo);
        gravarAbertos(t, entrada.tipo, abertos, gravados.map((g) => ({ codigo: g.codigo, titulo: g })));
        return { codigos };
      }
      const antes = await t.lerTitulo(String(pedido));
      if (!antes) throw new HttpsError('not-found', `Não existe o título ${String(pedido)}.`);
      const abertos = await lerAbertos(t, antes.tipo);
      if (antes.cancelamento) throw new HttpsError('failed-precondition', 'Título cancelado não se altera.');
      if (antes.tipo !== entrada.tipo) throw new HttpsError('invalid-argument', 'O tipo do título não muda.');
      if (antes.baixas.length && (antes.empresa !== entrada.empresa || antes.pessoa !== entrada.pessoa || Math.abs(antes.valor - entrada.valor) > 0.005)) {
        throw new HttpsError('failed-precondition', 'Título com baixa: a empresa, o cliente/fornecedor e o valor não mudam.');
      }
      const pago = r2(antes.baixas.reduce((s, x) => s + x.valor, 0));
      const depois: Titulo = {
        ...antes, ...entrada, condicao: antes.condicao, nomePessoa, saldo: r2(entrada.valor - pago),
      };
      depois.situacaoFinanceira = situacaoFinanceira(depois);
      t.gravarTitulo(depois, false);
      t.gravarHistorico({ uid, colecao: 'erp-titulos', codigo: depois.codigo, acao: 'alteracao', mudancas: mudancas(antes as unknown as AnyRecord, depois as unknown as AnyRecord) });
      gravarAbertos(t, depois.tipo, abertos, [{ codigo: depois.codigo, titulo: depois }]);
      return { codigos: [depois.codigo] };
    });
  };

  /** Cancela o título sem baixa, com o motivo: sai do saldo e da lista dos abertos. */
  const cancelar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    await autorizar(uid);
    const { codigo: pedido, motivo } = (data ?? {}) as AnyRecord;
    const cod = pedirCodigo(pedido);
    const m = texto(motivo, 200);
    if (!m) throw new HttpsError('invalid-argument', 'Informe o motivo do cancelamento.');
    if (m.length > 200) throw new HttpsError('invalid-argument', 'Motivo: até 200 letras.');
    return store.transacao(async (t) => {
      const antes = await t.lerTitulo(cod);
      if (!antes) throw new HttpsError('not-found', `Não existe o título ${cod}.`);
      const abertos = await lerAbertos(t, antes.tipo);
      if (antes.cancelamento) throw new HttpsError('failed-precondition', 'O título já está cancelado.');
      if (antes.baixas.length) throw new HttpsError('failed-precondition', 'Título com baixa não se cancela: exclua a baixa antes.');
      const depois: Titulo = { ...antes, cancelamento: { motivo: m, quando: hoje(), uid: uid! }, saldo: 0, situacaoFinanceira: 'cancelado' };
      t.gravarTitulo(depois, false);
      t.gravarHistorico({ uid, colecao: 'erp-titulos', codigo: cod, acao: 'cancelamento', mudancas: { cancelamento: { depois: depois.cancelamento } } });
      gravarAbertos(t, depois.tipo, abertos, [{ codigo: cod, titulo: depois }]);
      return { codigo: cod };
    });
  };

  /** Exclui o título criado no ERP, sem baixa (o que veio do Elevor se cancela, para a ligação com a contabilidade não se perder). */
  const excluir = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    await autorizar(uid);
    const cod = pedirCodigo(((data ?? {}) as AnyRecord).codigo);
    return store.transacao(async (t) => {
      const antes = await t.lerTitulo(cod);
      if (!antes) throw new HttpsError('not-found', `Não existe o título ${cod}.`);
      const abertos = await lerAbertos(t, antes.tipo);
      if (antes.baixas.length) throw new HttpsError('failed-precondition', 'Título com baixa não se exclui: exclua a baixa antes.');
      if ((antes as AnyRecord).importadoEm) throw new HttpsError('failed-precondition', 'Título que veio do Elevor não se exclui: cancele.');
      t.apagarTitulo(cod);
      t.gravarHistorico({ uid, colecao: 'erp-titulos', codigo: cod, acao: 'exclusao', mudancas: {}, antes });
      gravarAbertos(t, antes.tipo, abertos, [{ codigo: cod, titulo: null }]);
      return { codigo: cod };
    });
  };

  return { gravar, cancelar, excluir };
}

const mapa = (itens: unknown) => new Map((Array.isArray(itens) ? (itens as Item[]) : []).map((i) => [String(i.codigo), i]));
const lerCatalogo = async (nome: string) => (await db.collection('erp-catalogos').doc(nome).get()).get('itens');

const service = createErpTitulosService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const nomes = ['empresas', 'tipos-documento', 'situacoes-titulo', 'contas-bancarias', 'meios-pagamento', 'condicoes-pagamento', 'plano-contas', 'centros-custo', 'subcentros-custo'];
    const [empresas, tiposDocumento, situacoes, contas, meios, condicoes, planos, centros, subcentros] = await Promise.all(nomes.map(lerCatalogo));
    return {
      empresas: mapa(empresas), tiposDocumento: mapa(tiposDocumento), situacoes: mapa(situacoes), contas: mapa(contas), meios: mapa(meios),
      condicoes: mapa(condicoes), planos: mapa(planos), centros: mapa(centros), subcentros: mapa(subcentros),
    };
  },
  async nomePessoa(codigo) {
    const s = await db.collection('erp-pessoas').doc(codigo).get();
    return s.exists ? String(s.get('nome') ?? '') : null;
  },
  async transacao(fn) {
    return db.runTransaction(async (tx) => fn({
      async lerTitulo(codigo) {
        const s = await tx.get(db.collection('erp-titulos').doc(codigo));
        return s.exists ? (s.data() as Titulo) : null;
      },
      async lerContador() {
        const s = await tx.get(db.collection('erp-contadores').doc('titulos'));
        const n = Number(s.get('proximo'));
        return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
      },
      async lerAbertos(tipo) {
        const s = await tx.get(db.collection('erp-indices').doc(`titulos-abertos-${tipo}`));
        return Array.isArray(s.get('itens')) ? (s.get('itens') as AnyRecord[]) : [];
      },
      gravarTitulo(t, novo) {
        const agora = FieldValue.serverTimestamp();
        tx.set(db.collection('erp-titulos').doc(t.codigo), novo ? { ...t, criadoEm: agora, atualizadoEm: agora } : { ...t, atualizadoEm: agora }, { merge: !novo });
      },
      apagarTitulo(codigo) { tx.delete(db.collection('erp-titulos').doc(codigo)); },
      gravarContador(proximo) { tx.set(db.collection('erp-contadores').doc('titulos'), { proximo }, { merge: true }); },
      gravarAbertos(tipo, itens) { tx.set(db.collection('erp-indices').doc(`titulos-abertos-${tipo}`), { itens }); },
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: FieldValue.serverTimestamp() }); },
    }));
  },
});

export const erpTituloGravar = onCall({ region: 'southamerica-east1' }, (request) => service.gravar(request.auth?.uid, request.data));
export const erpTituloCancelar = onCall({ region: 'southamerica-east1' }, (request) => service.cancelar(request.auth?.uid, request.data));
export const erpTituloExcluir = onCall({ region: 'southamerica-east1' }, (request) => service.excluir(request.auth?.uid, request.data));

import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { temCredencial } from './credenciais.js';
import {
  hojeBrasilia, lerRegrasEstoque, movimentosDaOrigem, pedidoDeEstorno, prepararEstoque, r4, semEstorno, TIPOS_ESTOQUE, transacaoEstoque,
  type MovimentoKardex, type RegrasEstoque, type TransacaoEstoque,
} from './erpEstoqueMotor.js';
import { dataValida, NUMERACAO_INICIAL } from './erpTitulos.js';

// Acerto e contagem de estoque do ERP (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md): o acerto avulso (o saldo contado ou
// uma quantidade a mais ou a menos, com motivo), o estorno dele, e a contagem (gravar, excluir e Atualizar Estoque, que lança um acerto por
// produto divergente). Os movimentos passam pelo motor (erpEstoqueMotor.ts). No começo, só adm2.
type AnyRecord = Record<string, unknown>;
/** Os códigos do Elevor para o status da contagem: aberta e com o estoque atualizado. */
export const CONTAGEM_ABERTA = '0';
export const CONTAGEM_ATUALIZADA = '3';
const MAXIMO_ITENS = 150;

export type Contagem = {
  codigo: string; empresa: string; tipoEstoque: string; terceiro?: string; data: string; status: string; itens: Array<{ produto: string; quantidade: number; data?: string }>; movimentos?: string[];
};
type Acerto = {
  empresa: string; produto: string; tipoEstoque: string; terceiro: string; data: string; modo: 'saldo' | 'ajuste'; quantidade: number; custo?: number; motivo: string; observacao: string;
};

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const codigo = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? v.trim() : '');
const quantia = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9 ? r4(v) : NaN);

const conferirLugar = (b: AnyRecord, empresas: Set<string>, hoje: string): { empresa: string; tipoEstoque: string; terceiro: string; data: string } | string => {
  const [empresa, tipoEstoque, terceiro] = [codigo(b.empresa), codigo(b.tipoEstoque), codigo(b.terceiro)];
  if (!empresas.has(empresa)) return 'Escolha a empresa.';
  if (!TIPOS_ESTOQUE.includes(tipoEstoque)) return 'Escolha o tipo de estoque.';
  if (tipoEstoque === '3' && !terceiro) return 'No estoque Retirado, informe o cliente dono do estoque.';
  if (tipoEstoque === '1' && terceiro) return 'O estoque Próprio não tem cliente.';
  if (!dataValida(b.data as string)) return 'Data inválida.';
  if ((b.data as string) > hoje) return 'A data não pode ser depois de hoje.';
  return { empresa, tipoEstoque, terceiro, data: b.data as string };
};

export function conferirAcerto(bruto: unknown, empresas: Set<string>, hoje: string): Acerto | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Acerto inválido.';
  const b = bruto as AnyRecord;
  const lugar = conferirLugar(b, empresas, hoje);
  if (typeof lugar === 'string') return lugar;
  const produto = codigo(b.produto);
  const quantidade = quantia(b.quantidade);
  const motivo = texto(b.motivo, 60);
  if (!produto) return 'Escolha o produto.';
  if (b.modo !== 'saldo' && b.modo !== 'ajuste') return 'Escolha o tipo de acerto.';
  if (Number.isNaN(quantidade)) return b.modo === 'saldo' ? 'Informe o saldo contado.' : 'Informe a quantidade.';
  if (b.modo === 'ajuste' && !quantidade) return 'Informe a quantidade.';
  if (!motivo) return 'Escolha o motivo.';
  const custo = b.custo === undefined || b.custo === null ? undefined : b.custo;
  if (custo !== undefined && !(typeof custo === 'number' && Number.isFinite(custo) && custo >= 0 && custo <= 1e9)) return 'Custo inválido.';
  return { ...lugar, produto, modo: b.modo, quantidade, ...(custo !== undefined ? { custo: custo as number } : {}), motivo, observacao: texto(b.observacao, 200) };
}

export function conferirContagem(bruto: unknown, empresas: Set<string>, hoje: string): Omit<Contagem, 'codigo' | 'status'> | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Contagem inválida.';
  const b = bruto as AnyRecord;
  const lugar = conferirLugar(b, empresas, hoje);
  if (typeof lugar === 'string') return lugar;
  if (!Array.isArray(b.itens) || !b.itens.length) return 'Inclua pelo menos um produto.';
  if (b.itens.length > MAXIMO_ITENS) return `A contagem pode ter até ${MAXIMO_ITENS} produtos.`;
  const itens: Contagem['itens'] = [];
  for (const [k, x] of (b.itens as AnyRecord[]).entries()) {
    const produto = codigo(x?.produto);
    const quantidade = quantia(x?.quantidade);
    if (!produto) return `Linha ${k + 1}: escolha o produto.`;
    if (!(quantidade >= 0)) return `Linha ${k + 1}: informe a quantidade contada.`;
    if (itens.some((i) => i.produto === produto)) return `O produto ${produto} está repetido.`;
    itens.push({ produto, quantidade, data: dataValida(x.data as string) ? (x.data as string) : lugar.data });
  }
  const { terceiro, ...resto } = lugar;
  return { ...resto, ...(terceiro ? { terceiro } : {}), itens };
}

export interface TransacaoAcerto extends TransacaoEstoque {
  lerMovimento(codigo: string): Promise<MovimentoKardex | null>;
  movimentosDaContagem(codigo: string): Promise<MovimentoKardex[]>;
  lerContagem(codigo: string): Promise<Contagem | null>;
  lerContadorContagem(): Promise<number | null>;
  gravarContagem(c: Contagem, uid: string): void;
  apagarContagem(codigo: string): void;
  gravarContadorContagem(proximo: number): void;
  existePessoa(codigo: string): Promise<boolean>;
  existeProduto(codigo: string): Promise<boolean>;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpEstoqueStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  regras(): Promise<{ regras: Omit<RegrasEstoque, 'hoje'>; empresas: Set<string> }>;
  transacao<T>(fn: (t: TransacaoAcerto) => Promise<T>): Promise<T>;
}

export function createErpEstoqueService(store: ErpEstoqueStore, hoje = hojeBrasilia) {
  const autorizar = async (uid: string | undefined): Promise<string> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!temCredencial(await store.getEmployee(uid), 'adm2')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return uid;
  };
  const ler = async (uid: string | undefined) => {
    const quem = await autorizar(uid);
    const { regras, empresas } = await store.regras();
    return { quem, empresas, regras: { ...regras, hoje: hoje() } };
  };
  const conferirDono = async (t: TransacaoAcerto, terceiro: string | undefined) => {
    if (terceiro && !(await t.existePessoa(terceiro))) throw new HttpsError('failed-precondition', `Não existe a pessoa ${terceiro}.`);
  };
  const codigoDe = (data: unknown, oque: string) => {
    const c = codigo((data as AnyRecord | null)?.codigo);
    if (!c) throw new HttpsError('invalid-argument', `${oque} inválido.`);
    return c;
  };

  /** Acerto de Estoque: um movimento com a diferença. */
  const acertar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; saldo: number }> => {
    const { quem, empresas, regras } = await ler(uid);
    const a = conferirAcerto(data, empresas, regras.hoje);
    if (typeof a === 'string') throw new HttpsError('invalid-argument', a);
    return store.transacao(async (t) => {
      await conferirDono(t, a.terceiro);
      const { movimentos, gravar } = await prepararEstoque(t, quem, [{
        empresa: a.empresa, produto: a.produto, tipoEstoque: a.tipoEstoque, terceiro: a.terceiro, data: a.data, origem: { tipo: 'acerto' }, custo: a.custo,
        observacao: [a.motivo, a.observacao].filter(Boolean).join(': '),
        ...(a.modo === 'saldo' ? { saldoContado: a.quantidade } : { tipo: a.quantidade > 0 ? 'E' as const : 'S' as const, quantidade: Math.abs(a.quantidade) }),
      }], regras);
      if (!movimentos.length) throw new HttpsError('failed-precondition', 'O saldo não muda: nada a acertar.');
      gravar();
      const m = movimentos[0];
      t.gravarHistorico({ uid: quem, colecao: 'erp-kardex', codigo: m.codigo, acao: 'inclusao', mudancas: { produto: { depois: m.produto }, tipo: { depois: m.tipo }, quantidade: { depois: m.quantidade } } });
      return { codigo: m.codigo, saldo: m.saldoApos };
    });
  };

  /** Desfaz um acerto do ERP com o movimento contrário, hoje. */
  const estornar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const { quem, regras } = await ler(uid);
    const cod = codigoDe(data, 'Movimento');
    const motivo = texto((data as AnyRecord).motivo, 150);
    if (!motivo) throw new HttpsError('invalid-argument', 'Informe o motivo.');
    return store.transacao(async (t) => {
      const m = await t.lerMovimento(cod);
      if (!m) throw new HttpsError('not-found', `Não existe o movimento ${cod}.`);
      if (m.origem.tipo !== 'acerto' || m.seq < NUMERACAO_INICIAL) throw new HttpsError('failed-precondition', 'Só se estorna por aqui o acerto lançado no ERP.');
      if (m.estornoDe) throw new HttpsError('failed-precondition', 'Este movimento já é um estorno.');
      if ((m as AnyRecord).estornadoPor) throw new HttpsError('failed-precondition', 'Este acerto já foi estornado.');
      const { movimentos, gravar } = await prepararEstoque(t, quem, [pedidoDeEstorno(m, regras.hoje, motivo)], regras);
      gravar();
      t.gravarHistorico({ uid: quem, colecao: 'erp-kardex', codigo: cod, acao: 'estorno', mudancas: { estornadoPor: { depois: movimentos[0].codigo } }, motivo });
      return { codigo: movimentos[0].codigo };
    });
  };

  /** Grava a contagem nova ou aberta, sem mexer no estoque. */
  const gravarContagem = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const { quem, empresas, regras } = await ler(uid);
    const pedido = codigo((data as AnyRecord | null)?.codigo);
    const c = conferirContagem(data, empresas, regras.hoje);
    if (typeof c === 'string') throw new HttpsError('invalid-argument', c);
    return store.transacao(async (t) => {
      await conferirDono(t, c.terceiro);
      const existem = await Promise.all(c.itens.map((i) => t.existeProduto(i.produto)));
      const falta = existem.indexOf(false);
      if (falta >= 0) throw new HttpsError('failed-precondition', `Não existe o produto ${c.itens[falta].produto}.`);
      let cod = pedido;
      let proximo: number | null = null;
      if (pedido) {
        const antes = await t.lerContagem(pedido);
        if (!antes) throw new HttpsError('not-found', `Não existe a contagem ${pedido}.`);
        if (antes.status !== CONTAGEM_ABERTA) throw new HttpsError('failed-precondition', 'Só a contagem aberta pode mudar.');
      } else {
        proximo = (await t.lerContadorContagem()) ?? NUMERACAO_INICIAL;
        cod = String(proximo);
      }
      t.gravarContagem({ codigo: cod, ...c, status: CONTAGEM_ABERTA }, quem);
      if (proximo) t.gravarContadorContagem(proximo + 1);
      t.gravarHistorico({ uid: quem, colecao: 'erp-contagens', codigo: cod, acao: pedido ? 'alteracao' : 'inclusao', mudancas: { itens: { depois: c.itens.length } } });
      return { codigo: cod };
    });
  };

  /** Atualizar Estoque: um acerto por produto cujo contado difere do saldo na data da contagem. */
  const atualizarContagem = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; acertos: number }> => {
    const { quem, regras } = await ler(uid);
    const cod = codigoDe(data, 'Contagem');
    return store.transacao(async (t) => {
      const c = await t.lerContagem(cod);
      if (!c) throw new HttpsError('not-found', `Não existe a contagem ${cod}.`);
      if (c.status !== CONTAGEM_ABERTA) throw new HttpsError('failed-precondition', 'O estoque desta contagem já foi atualizado.');
      const { movimentos, gravar } = await prepararEstoque(t, quem, c.itens.map((i) => ({
        empresa: c.empresa, produto: i.produto, tipoEstoque: c.tipoEstoque, terceiro: c.terceiro, data: c.data, origem: { tipo: 'contagem' as const, codigo: cod },
        saldoContado: i.quantidade, observacao: `Contagem ${cod}`,
      })), regras);
      gravar();
      t.gravarContagem({ ...c, status: CONTAGEM_ATUALIZADA, movimentos: movimentos.map((m) => m.codigo) }, quem);
      t.gravarHistorico({ uid: quem, colecao: 'erp-contagens', codigo: cod, acao: 'alteracao', mudancas: { status: { antes: CONTAGEM_ABERTA, depois: CONTAGEM_ATUALIZADA }, acertos: { depois: movimentos.length } } });
      return { codigo: cod, acertos: movimentos.length };
    });
  };

  /** Exclui a contagem aberta, ou reabre a atualizada no ERP, desfazendo os acertos. */
  const excluirContagem = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; reaberta: boolean }> => {
    const { quem, regras } = await ler(uid);
    const cod = codigoDe(data, 'Contagem');
    const reabrir = (data as AnyRecord).reabrir === true;
    return store.transacao(async (t) => {
      const c = await t.lerContagem(cod);
      if (!c) throw new HttpsError('not-found', `Não existe a contagem ${cod}.`);
      if (Number(cod) < NUMERACAO_INICIAL) throw new HttpsError('failed-precondition', 'A contagem veio do Elevor e não muda.');
      if (!reabrir) {
        if (c.status !== CONTAGEM_ABERTA) throw new HttpsError('failed-precondition', 'O estoque desta contagem já foi atualizado: reabra antes de excluir.');
        t.apagarContagem(cod);
        t.gravarHistorico({ uid: quem, colecao: 'erp-contagens', codigo: cod, acao: 'exclusao', mudancas: {}, antes: c });
        return { codigo: cod, reaberta: false };
      }
      if (c.status === CONTAGEM_ABERTA) throw new HttpsError('failed-precondition', 'A contagem já está aberta.');
      const desfazer = semEstorno(await t.movimentosDaContagem(cod));
      const { gravar } = await prepararEstoque(t, quem, desfazer.map((m) => pedidoDeEstorno(m, regras.hoje, `contagem ${cod} reaberta`)), regras);
      gravar();
      const aberta: Contagem = { ...c, status: CONTAGEM_ABERTA };
      delete aberta.movimentos;
      t.gravarContagem(aberta, quem);
      t.gravarHistorico({ uid: quem, colecao: 'erp-contagens', codigo: cod, acao: 'estorno', mudancas: { status: { antes: c.status, depois: CONTAGEM_ABERTA } } });
      return { codigo: cod, reaberta: true };
    });
  };

  return { acertar, estornar, gravarContagem, atualizarContagem, excluirContagem };
}

const service = createErpEstoqueService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  regras: lerRegrasEstoque,
  transacao: (fn) => db.runTransaction(async (tx) => {
    const agora = () => FieldValue.serverTimestamp();
    const existe = async (colecao: string, c: string) => (await tx.get(db.collection(colecao).doc(c))).exists;
    const contagens = db.collection('erp-contagens');
    const contador = db.collection('erp-contadores').doc('contagens');
    return fn({
      ...transacaoEstoque(tx),
      async lerMovimento(c) {
        const s = await tx.get(db.collection('erp-kardex').doc(c));
        if (!s.exists) return null;
        // O estorno aponta para o original: se há um, o original já foi desfeito.
        const estorno = await tx.get(db.collection('erp-kardex').where('estornoDe', '==', c).limit(1));
        return { ...(s.data() as MovimentoKardex), ...(estorno.empty ? {} : { estornadoPor: estorno.docs[0].id }) };
      },
      movimentosDaContagem: (c) => movimentosDaOrigem(tx, 'contagem', c),
      async lerContagem(c) {
        const s = await tx.get(contagens.doc(c));
        return s.exists ? (s.data() as Contagem) : null;
      },
      async lerContadorContagem() {
        const n = Number((await tx.get(contador)).get('proximo'));
        return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
      },
      gravarContagem(c, uid) { tx.set(contagens.doc(c.codigo), { ...c, atualizadoPor: uid, atualizadoEm: agora() }); },
      apagarContagem(c) { tx.delete(contagens.doc(c)); },
      gravarContadorContagem(proximo) { tx.set(contador, { proximo }, { merge: true }); },
      existePessoa: (c) => existe('erp-pessoas', c),
      existeProduto: (c) => existe('erp-produtos', c),
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
    });
  }),
});

const opcoes = { region: 'southamerica-east1' };
export const erpEstoqueAcertar = onCall(opcoes, (request) => service.acertar(request.auth?.uid, request.data));
export const erpEstoqueEstornar = onCall(opcoes, (request) => service.estornar(request.auth?.uid, request.data));
export const erpContagemGravar = onCall(opcoes, (request) => service.gravarContagem(request.auth?.uid, request.data));
export const erpContagemAtualizar = onCall(opcoes, (request) => service.atualizarContagem(request.auth?.uid, request.data));
export const erpContagemExcluir = onCall(opcoes, (request) => service.excluirContagem(request.auth?.uid, request.data));

import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import {
  hojeBrasilia, lerRegrasEstoque, movimentosDaOrigem, pedidoDeEstorno, prepararEstoque, r4, r6, semEstorno, transacaoEstoque,
  type MovimentoKardex, type PedidoEstoque, type RegrasEstoque, type TransacaoEstoque,
} from './erpEstoqueMotor.js';
import { dataValida } from './erpTitulos.js';

// Ordem de produção (OP) do ERP (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md; escolhas A a F do Módulo 4): gravar, mudar o
// status, cancelar e excluir. Ao entrar num status que atualiza estoque, a OP dá saída nos componentes e entrada no produto, pelo custo somado
// deles, no Kardex (erpEstoqueMotor.ts); ao sair dele, ou ao cancelar, estorna. Tudo numa transação, com o índice (erp-indices/producoes) e o
// histórico. No começo, só adm2, e só o estoque Próprio (o único que o Elevor usou na produção).
type AnyRecord = Record<string, unknown>;

export type StatusProducao = { codigo: string; descricao: string; sequencia: number; atualizaEstoque: boolean; finalizado: boolean };
export type Componente = { produto: string; quantidade: number; custoMedio: number };
export type Producao = AnyRecord & {
  codigo: string; empresa: string; cliente?: string; produto: string; formulacao?: string; quantidade: number; status: string; situacao: 'normal' | 'cancelada';
  motivoCancelamento?: string; abertura: string; previsao?: string; fechamento?: string; estoqueAtualizado: boolean; estoqueAtualizadoEm?: string;
  tipoEstoqueProduto: string; tipoEstoqueComponentes: string; observacao?: string; componentes: Componente[]; pedidos: Array<{ pedido: string; item: number }>;
};
type Entrada = {
  empresa: string; cliente: string; produto: string; formulacao: string; quantidade: number; status: string; previsao: string; observacao: string;
  componentes: Array<{ produto: string; quantidade: number }> | null; pedidos: Array<{ pedido: string; item: number }>;
};
type ProdutoOp = AnyRecord & {
  descricao?: string; estoques?: Array<{ empresa: string; tipo: string; cliente: string; custoMedio: number }>;
  formulacoes?: Array<{ codigo: string; padrao: boolean; itens: Array<{ componente: string; quantidade: number; perda: number }> }>;
};

const codigo = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? v.trim() : '');
const quantia = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e9 ? r4(v) : NaN);
const textoLivre = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const MAXIMO_COMPONENTES = 60;
/** Tira os campos vazios: ausente vale vazio, como na importação. */
const semVazios = <T extends AnyRecord>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined)) as T;

export function conferirProducao(bruto: unknown, empresas: Set<string>): Entrada | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Ordem de produção inválida.';
  const b = bruto as AnyRecord;
  const empresa = codigo(b.empresa);
  const produto = codigo(b.produto);
  const quantidade = quantia(b.quantidade);
  if (!empresas.has(empresa)) return 'Escolha a empresa.';
  if (!produto) return 'Escolha o produto a produzir.';
  if (!(quantidade > 0)) return 'Informe a quantidade a produzir.';
  const previsao = typeof b.previsao === 'string' ? b.previsao : '';
  if (previsao && !dataValida(previsao)) return 'Data de previsão inválida.';
  let componentes: Entrada['componentes'] = null;
  if (b.componentes !== undefined && b.componentes !== null) {
    if (!Array.isArray(b.componentes) || b.componentes.length > MAXIMO_COMPONENTES) return `A OP pode ter até ${MAXIMO_COMPONENTES} componentes.`;
    componentes = [];
    for (const [k, c] of (b.componentes as AnyRecord[]).entries()) {
      const p = codigo(c?.produto);
      const q = quantia(c?.quantidade);
      if (!p) return `Componente ${k + 1}: escolha o produto.`;
      if (Number.isNaN(q)) return `Componente ${k + 1}: informe a quantidade.`;
      if (p === produto) return `Componente ${k + 1}: é o próprio produto da OP.`;
      componentes.push({ produto: p, quantidade: q });
    }
  }
  const pedidos: Entrada['pedidos'] = [];
  for (const p of Array.isArray(b.pedidos) ? (b.pedidos as AnyRecord[]) : []) {
    const pedido = codigo(p?.pedido);
    if (!pedido || !Number.isSafeInteger(p?.item) || (p.item as number) < 1) return 'Item de pedido inválido.';
    if (!pedidos.some((x) => x.pedido === pedido && x.item === p.item)) pedidos.push({ pedido, item: p.item as number });
  }
  return {
    empresa, cliente: codigo(b.cliente), produto, formulacao: codigo(b.formulacao), quantidade, status: typeof b.status === 'string' ? b.status.trim() : '', previsao,
    observacao: textoLivre(b.observacao, 4000), componentes, pedidos,
  };
}

/** A entrada da OP no índice compacto (a limpeza monta a mesma, em limpezaProducao.ts). */
export const entradaProducao = (o: Producao, nomeCliente: string) => ({
  codigo: o.codigo, empresa: o.empresa, produto: o.produto, quantidade: o.quantidade, status: o.status, situacao: o.situacao, abertura: o.abertura, previsao: o.previsao ?? '',
  fechamento: o.fechamento ?? '', cliente: o.cliente ?? '', nomeCliente, pedidos: [...new Set(o.pedidos.map((p) => p.pedido))],
});

export interface TransacaoProducao extends TransacaoEstoque {
  lerOp(codigo: string): Promise<Producao | null>;
  movimentosDaOp(codigo: string): Promise<MovimentoKardex[]>;
  lerIndiceOps(): Promise<AnyRecord[]>;
  lerContadorOp(): Promise<number | null>;
  lerPessoa(codigo: string): Promise<AnyRecord | null>;
  lerPedido(codigo: string): Promise<AnyRecord | null>;
  gravarOp(o: Producao, uid: string): void;
  apagarOp(codigo: string): void;
  gravarIndiceOps(itens: AnyRecord[]): void;
  gravarContadorOp(proximo: number): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpProducaoStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  regras(): Promise<{ regras: Omit<RegrasEstoque, 'hoje'>; empresas: Set<string> }>;
  status(): Promise<StatusProducao[]>;
  transacao<T>(fn: (t: TransacaoProducao) => Promise<T>): Promise<T>;
}

export function createErpProducaoService(store: ErpProducaoStore, hoje = hojeBrasilia) {
  const ler = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-producao')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const [{ regras, empresas }, lista] = await Promise.all([store.regras(), store.status()]);
    const status = [...lista].sort((a, b) => a.sequencia - b.sequencia);
    return { quem: uid, regras: { ...regras, hoje: hoje() }, empresas, status, porCodigo: new Map(status.map((s) => [s.codigo, s])) };
  };
  const codigoDe = (data: unknown) => {
    const c = codigo((data as AnyRecord | null)?.codigo);
    if (!c) throw new HttpsError('invalid-argument', 'Ordem de produção inválida.');
    return c;
  };
  const lerExistente = async (t: TransacaoProducao, cod: string) => {
    const o = await t.lerOp(cod);
    if (!o) throw new HttpsError('not-found', `Não existe a ordem de produção ${cod}.`);
    if (o.situacao === 'cancelada') throw new HttpsError('failed-precondition', 'A ordem de produção está cancelada.');
    return o;
  };
  const noIndice = (itens: AnyRecord[], entrada: AnyRecord) => [entrada, ...itens.filter((i) => String(i.codigo) !== entrada.codigo)].sort((a, b) => Number(b.codigo) - Number(a.codigo));
  const nomeNoIndice = (itens: AnyRecord[], cod: string) => String(itens.find((i) => String(i.codigo) === cod)?.nomeCliente ?? '');

  /** Grava a OP nova ou os dados de uma que existe. Com o estoque atualizado, o produto, a quantidade e os componentes não mudam. */
  const gravar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const { quem, regras, empresas, status, porCodigo } = await ler(uid);
    const e = conferirProducao(data, empresas);
    if (typeof e === 'string') throw new HttpsError('invalid-argument', e);
    const pedido = codigo((data as AnyRecord).codigo);
    return store.transacao(async (t) => {
      const antes = pedido ? await lerExistente(t, pedido) : null;
      const produto = (await t.lerProduto(e.produto)) as ProdutoOp | null;
      if (!produto) throw new HttpsError('failed-precondition', `Não existe o produto ${e.produto}.`);
      const cliente = e.cliente ? await t.lerPessoa(e.cliente) : null;
      if (e.cliente && !cliente) throw new HttpsError('failed-precondition', `Não existe a pessoa ${e.cliente}.`);
      const formula = e.formulacao ? produto.formulacoes?.find((f) => f.codigo === e.formulacao) : produto.formulacoes?.find((f) => f.padrao) ?? produto.formulacoes?.[0];
      if (e.formulacao && !formula && antes?.formulacao !== e.formulacao) throw new HttpsError('failed-precondition', 'A formulação escolhida não é deste produto.');
      const grade = e.componentes ?? (formula?.itens ?? []).map((i) => ({ produto: i.componente, quantidade: r4(i.quantidade * e.quantidade * (1 + (i.perda || 0) / 100)) }));

      let componentes: Componente[];
      if (antes?.estoqueAtualizado) {
        const igual = antes.empresa === e.empresa && antes.produto === e.produto && Math.abs(antes.quantidade - e.quantidade) < 0.0001 && (!e.componentes
          || (e.componentes.length === antes.componentes.length && e.componentes.every((c, k) => c.produto === antes.componentes[k].produto && Math.abs(c.quantidade - antes.componentes[k].quantidade) < 0.0001)));
        if (!igual) throw new HttpsError('failed-precondition', 'O estoque desta OP já foi atualizado: volte o status para um que não atualiza estoque antes de mudar o produto, a quantidade ou os componentes.');
        componentes = antes.componentes;
      } else {
        const lidos = new Map(await Promise.all([...new Set(grade.map((c) => c.produto))].map(async (c) => [c, (await t.lerProduto(c)) as ProdutoOp | null] as const)));
        const falta = [...lidos].find(([, p]) => !p);
        if (falta) throw new HttpsError('failed-precondition', `Não existe o componente ${falta[0]}.`);
        componentes = grade.map((c) => ({ ...c, custoMedio: lidos.get(c.produto)!.estoques?.find((l) => l.empresa === e.empresa && l.tipo === '1')?.custoMedio ?? 0 }));
      }
      for (const cod of new Set(e.pedidos.map((p) => p.pedido))) {
        const ped = await t.lerPedido(cod);
        if (!ped || ped.situacao === 'cancelado') throw new HttpsError('failed-precondition', `O pedido ${cod} não existe ou está cancelado.`);
        for (const p of e.pedidos.filter((x) => x.pedido === cod)) {
          const item = (ped.itens as AnyRecord[] | undefined)?.find((i) => i.item === p.item);
          if (!item || String(item.produto) !== e.produto) throw new HttpsError('failed-precondition', `O item ${p.item} do pedido ${cod} não é do produto ${e.produto}.`);
        }
      }
      const indice = await t.lerIndiceOps();
      let cod = pedido;
      let proximo = 0;
      let st = antes?.status ?? '';
      if (!antes) {
        const inicial = e.status ? porCodigo.get(e.status) : status.find((s) => !s.finalizado && !s.atualizaEstoque);
        if (!inicial) throw new HttpsError('invalid-argument', 'Status desconhecido.');
        if (inicial.finalizado || inicial.atualizaEstoque) throw new HttpsError('failed-precondition', 'A OP nova não pode nascer num status que finaliza ou atualiza o estoque.');
        st = inicial.codigo;
        // A OP continua a sequência do Elevor (escolha E): depois da maior que existe.
        proximo = Math.max((await t.lerContadorOp()) ?? 1, ...indice.map((i) => Number(i.codigo) + 1));
        cod = String(proximo);
      }
      const op = semVazios({
        ...(antes ?? {}), codigo: cod, empresa: e.empresa, cliente: e.cliente, produto: e.produto, formulacao: e.formulacao || formula?.codigo || '', quantidade: e.quantidade, status: st,
        situacao: 'normal', abertura: antes?.abertura ?? regras.hoje, previsao: e.previsao, estoqueAtualizado: antes?.estoqueAtualizado ?? false,
        tipoEstoqueProduto: antes?.tipoEstoqueProduto ?? '1', tipoEstoqueComponentes: antes?.tipoEstoqueComponentes ?? '1', observacao: e.observacao, componentes, pedidos: e.pedidos,
      } as Producao);
      t.gravarOp(op, quem);
      t.gravarIndiceOps(noIndice(indice, entradaProducao(op, String(cliente?.nome ?? ''))));
      if (!antes) t.gravarContadorOp(proximo + 1);
      t.gravarHistorico({
        uid: quem, colecao: 'erp-producoes', codigo: cod, acao: antes ? 'alteracao' : 'inclusao',
        mudancas: { quantidade: antes ? { antes: antes.quantidade, depois: op.quantidade } : { depois: op.quantidade }, componentes: { depois: componentes.length } },
      });
      return { codigo: cod };
    });
  };

  /** A saída dos componentes e a entrada do produto, pelo custo somado deles. */
  const pedidosDaOp = (o: Producao, data: string): PedidoEstoque[] => {
    const origem = { tipo: 'producao' as const, codigo: o.codigo };
    const usados = o.componentes.filter((c) => c.quantidade > 0);
    return [
      ...usados.map((c): PedidoEstoque => ({ empresa: o.empresa, produto: c.produto, tipoEstoque: o.tipoEstoqueComponentes, data, origem, tipo: 'S', quantidade: c.quantidade, observacao: `Consumo da OP ${o.codigo}` })),
      {
        empresa: o.empresa, produto: o.produto, tipoEstoque: o.tipoEstoqueProduto, data, origem, tipo: 'E', quantidade: o.quantidade, observacao: `Produção da OP ${o.codigo}`,
        custo: (feitos) => { const total = feitos.reduce((s, m) => s + m.quantidade * m.custo, 0); return total > 0 ? r6(total / o.quantidade) : undefined; },
      },
    ];
  };

  /** Muda o status; o que atualiza estoque lança o Kardex, e sair dele estorna. */
  const mudarStatus = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; movimentos: number; custo: number | null }> => {
    const { quem, regras, porCodigo } = await ler(uid);
    const cod = codigoDe(data);
    const b = data as AnyRecord;
    const novo = porCodigo.get(String(b.status ?? ''));
    if (!novo) throw new HttpsError('invalid-argument', 'Status desconhecido.');
    const dia = b.data === undefined || b.data === '' ? regras.hoje : String(b.data);
    if (!dataValida(dia)) throw new HttpsError('invalid-argument', 'Data inválida.');
    return store.transacao(async (t) => {
      const o = await lerExistente(t, cod);
      if (o.status === novo.codigo) throw new HttpsError('failed-precondition', `A OP já está em ${novo.descricao}.`);
      const [atualiza, desfaz] = [novo.atualizaEstoque && !o.estoqueAtualizado, !novo.atualizaEstoque && o.estoqueAtualizado];
      const anteriores = desfaz ? await t.movimentosDaOp(cod) : [];
      const indice = await t.lerIndiceOps();
      const pedidos = atualiza ? pedidosDaOp(o, dia) : desfaz ? semEstorno(anteriores).map((m) => pedidoDeEstorno(m, regras.hoje, `OP ${cod} voltou para ${novo.descricao}`)) : [];
      const { movimentos, gravar: gravarEstoque } = pedidos.length ? await prepararEstoque(t, quem, pedidos, regras) : { movimentos: [], gravar: () => undefined };
      const op: Producao = { ...o, status: novo.codigo };
      if (atualiza) {
        op.estoqueAtualizado = true;
        op.estoqueAtualizadoEm = dia;
        const saidas = movimentos.filter((m) => m.tipo === 'S');
        let k = 0;
        op.componentes = o.componentes.map((c) => (c.quantidade > 0 ? { ...c, custoMedio: saidas[k++].custo } : c));
      }
      if (desfaz) { op.estoqueAtualizado = false; delete op.estoqueAtualizadoEm; }
      if (novo.finalizado) op.fechamento = o.fechamento ?? dia; else delete op.fechamento;
      gravarEstoque();
      t.gravarOp(op, quem);
      t.gravarIndiceOps(noIndice(indice, entradaProducao(op, nomeNoIndice(indice, cod))));
      t.gravarHistorico({
        uid: quem, colecao: 'erp-producoes', codigo: cod, acao: 'alteracao',
        mudancas: { status: { antes: o.status, depois: novo.codigo }, ...(atualiza || desfaz ? { estoqueAtualizado: { antes: o.estoqueAtualizado, depois: op.estoqueAtualizado } } : {}) },
      });
      return { codigo: cod, movimentos: movimentos.length, custo: atualiza ? movimentos[movimentos.length - 1].custo : null };
    });
  };

  /** Cancela a OP, desfazendo o estoque que ela mexeu. */
  const cancelar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; movimentos: number }> => {
    const { quem, regras } = await ler(uid);
    const cod = codigoDe(data);
    const motivo = textoLivre((data as AnyRecord).motivo, 500);
    if (!motivo) throw new HttpsError('invalid-argument', 'Informe o motivo do cancelamento.');
    return store.transacao(async (t) => {
      const o = await lerExistente(t, cod);
      const desfazer = o.estoqueAtualizado ? semEstorno(await t.movimentosDaOp(cod)) : [];
      const indice = await t.lerIndiceOps();
      const { movimentos, gravar: gravarEstoque } = desfazer.length ? await prepararEstoque(t, quem, desfazer.map((m) => pedidoDeEstorno(m, regras.hoje, `OP ${cod} cancelada`)), regras) : { movimentos: [], gravar: () => undefined };
      const op: Producao = { ...o, situacao: 'cancelada', motivoCancelamento: motivo, estoqueAtualizado: false };
      delete op.estoqueAtualizadoEm;
      gravarEstoque();
      t.gravarOp(op, quem);
      t.gravarIndiceOps(noIndice(indice, entradaProducao(op, nomeNoIndice(indice, cod))));
      t.gravarHistorico({ uid: quem, colecao: 'erp-producoes', codigo: cod, acao: 'cancelamento', mudancas: { situacao: { antes: 'normal', depois: 'cancelada' } }, motivo });
      return { codigo: cod, movimentos: movimentos.length };
    });
  };

  /** Exclui a OP criada no ERP que nunca mexeu no estoque. */
  const excluir = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const { quem } = await ler(uid);
    const cod = codigoDe(data);
    return store.transacao(async (t) => {
      const o = await lerExistente(t, cod);
      if (o.importadoEm) throw new HttpsError('failed-precondition', 'A OP veio do Elevor: cancele em vez de excluir.');
      if (o.estoqueAtualizado || (await t.movimentosDaOp(cod)).length) throw new HttpsError('failed-precondition', 'Esta OP já movimentou o estoque: cancele em vez de excluir.');
      const indice = await t.lerIndiceOps();
      t.apagarOp(cod);
      t.gravarIndiceOps(indice.filter((i) => String(i.codigo) !== cod));
      t.gravarHistorico({ uid: quem, colecao: 'erp-producoes', codigo: cod, acao: 'exclusao', mudancas: {}, antes: o });
      return { codigo: cod };
    });
  };

  return { gravar, mudarStatus, cancelar, excluir };
}

const service = createErpProducaoService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  regras: lerRegrasEstoque,
  async status() {
    const itens = (await db.collection('erp-catalogos').doc('status-producao').get()).get('itens');
    return (Array.isArray(itens) ? (itens as AnyRecord[]) : []).map((i) => ({
      codigo: String(i.codigo), descricao: String(i.descricao ?? ''), sequencia: Number(i.sequencia ?? 0), atualizaEstoque: i.atualizaEstoque === true, finalizado: i.finalizado === true,
    }));
  },
  transacao: (fn) => db.runTransaction(async (tx) => {
    const agora = () => FieldValue.serverTimestamp();
    const ops = db.collection('erp-producoes');
    const contador = db.collection('erp-contadores').doc('producoes');
    const indice = db.collection('erp-indices').doc('producoes');
    const ler = async (colecao: string, c: string) => { const s = await tx.get(db.collection(colecao).doc(c)); return s.exists ? (s.data() as AnyRecord) : null; };
    return fn({
      ...transacaoEstoque(tx),
      lerOp: (c) => ler('erp-producoes', c) as Promise<Producao | null>,
      movimentosDaOp: (c) => movimentosDaOrigem(tx, 'producao', c),
      async lerIndiceOps() {
        const itens = (await tx.get(indice)).get('itens');
        return Array.isArray(itens) ? (itens as AnyRecord[]) : [];
      },
      async lerContadorOp() {
        const n = Number((await tx.get(contador)).get('proximo'));
        return Number.isSafeInteger(n) && n > 0 ? n : null;
      },
      lerPessoa: (c) => ler('erp-pessoas', c),
      lerPedido: (c) => ler('erp-pedidos', c),
      gravarOp(o, uid) { tx.set(ops.doc(o.codigo), { ...o, atualizadoPor: uid, atualizadoEm: agora() }); },
      apagarOp(c) { tx.delete(ops.doc(c)); },
      gravarIndiceOps(itens) { tx.set(indice, { itens }, { merge: true }); },
      gravarContadorOp(proximo) { tx.set(contador, { proximo }, { merge: true }); },
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
    });
  }),
});

const opcoes = { region: 'southamerica-east1' };
export const erpProducaoGravar = onCall(opcoes, (request) => service.gravar(request.auth?.uid, request.data));
export const erpProducaoStatus = onCall(opcoes, (request) => service.mudarStatus(request.auth?.uid, request.data));
export const erpProducaoCancelar = onCall(opcoes, (request) => service.cancelar(request.auth?.uid, request.data));
export const erpProducaoExcluir = onCall(opcoes, (request) => service.excluir(request.auth?.uid, request.data));

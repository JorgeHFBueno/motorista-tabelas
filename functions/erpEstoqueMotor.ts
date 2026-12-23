import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { entradaIndice, parteDoIndice } from './erpProdutos.js';
import { NUMERACAO_INICIAL } from './erpTitulos.js';

// O motor de estoque do ERP (Comercial, Estoques e Produção; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Projeto do banco do
// Comercial e Estoques", escolhas A a D): tudo que mexe no estoque (acerto, contagem, produção e, depois, expedição e nota) passa por aqui.
// Numa transação, grava o movimento (erp-kardex), a linha do saldo no produto (erp-produtos.estoques) e as duas entradas do produto nos
// índices (erp-indices/produtos-N e estoque-N).
// - O saldo é por chave: produto + empresa + tipo de estoque + terceiro (o dono, nos tipos 2 e 3).
// - `saldoApos` segue a data: o movimento com data anterior a outros soma nos saldos dos que vêm depois.
// - O custo médio segue a ordem de lançamento, como no Elevor: a entrada com custo refaz a média (saldo negativo não entra na conta), a
//   saída sai pelo custo médio, e o estorno de uma entrada devolve o custo médio de antes dela (ou, se outra entrada já mexeu na média,
//   tira o valor que ela pôs).
// - Não se lança até o dia do fechamento (erp-catalogos/parametros.estoque.fechadoAte: o dia do backup, até a virada) nem no futuro.
type AnyRecord = Record<string, unknown>;

export type LinhaEstoque = {
  empresa: string; tipo: string; cliente: string; saldo: number; custo: number; custoMedio: number; minimo: number; maximo: number;
  ultimaEntrada: string; ultimaSaida: string; ultimaCompra: string;
};
export type ProdutoEstoque = AnyRecord & { codigo: string; descricao?: string; estoques?: LinhaEstoque[] };
export type OrigemEstoque = { tipo: 'nota' | 'producao' | 'acerto' | 'contagem' | 'manual'; codigo?: string; numero?: string };
export type MovimentoKardex = {
  codigo: string; seq: number; empresa: string; produto: string; tipoEstoque: string; terceiro?: string; chave: string; data: string; tipo: 'E' | 'S';
  quantidade: number; saldoApos: number; custo: number; custoMedioApos: number;
  /** Só na entrada que mudou a média: o custo médio de antes, para o estorno. */
  custoMedioAntes?: number; origem: OrigemEstoque; pessoa?: string; observacao?: string;
  saldoInformado?: number; estornoDe?: string; criadoPor?: string;
};
export type PedidoEstoque = {
  empresa: string; produto: string; tipoEstoque: string; terceiro?: string; data: string; origem: OrigemEstoque; pessoa?: string; observacao?: string;
  /** A quantidade com o sentido, ou o saldo contado naquela data (o motor acha a diferença). */
  tipo?: 'E' | 'S'; quantidade?: number; saldoContado?: number;
  /** O custo unitário da entrada; a conta recebe os movimentos já feitos neste lote (a produção soma os componentes). */
  custo?: number | ((feitos: MovimentoKardex[]) => number | undefined);
  estornoDe?: MovimentoKardex;
};
export type RegrasEstoque = { hoje: string; fechadoAte: string; bloqueiaNegativo: Set<string> };

export interface TransacaoEstoque {
  lerProduto(codigo: string): Promise<ProdutoEstoque | null>;
  lerContadorKardex(): Promise<number | null>;
  /** Os movimentos da chave com data depois de `data`, na ordem da data e do seq. */
  lerPosteriores(chave: string, data: string): Promise<MovimentoKardex[]>;
  lerIndice(nome: string): Promise<AnyRecord[]>;
  gravarMovimento(m: MovimentoKardex): void;
  corrigirSaldo(codigo: string, saldoApos: number): void;
  gravarEstoques(produto: string, estoques: LinhaEstoque[]): void;
  gravarIndice(nome: string, itens: AnyRecord[]): void;
  gravarContadorKardex(proximo: number): void;
}

export const PARTES_ESTOQUE = 4;
/** Quantos movimentos depois da data o motor corrige numa transação. */
const MAXIMO_POSTERIORES = 200;
export const TIPOS_ESTOQUE = ['1', '2', '3'];
const TEM_TERCEIRO = ['2', '3'];
export const r4 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 1e4) / 1e4;
export const r6 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 1e6) / 1e6;
const comSinal = (m: Pick<MovimentoKardex, 'tipo' | 'quantidade'>) => (m.tipo === 'E' ? m.quantidade : -m.quantidade);
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const dataBr = (d: string) => d.split('-').reverse().join('/');
const falha = (mensagem: string): never => { throw new HttpsError('failed-precondition', mensagem); };

export const chaveEstoque = (p: Pick<PedidoEstoque, 'produto' | 'empresa' | 'tipoEstoque' | 'terceiro'>) =>
  `${p.produto}|${p.empresa}|${p.tipoEstoque}|${TEM_TERCEIRO.includes(p.tipoEstoque) ? p.terceiro ?? '' : ''}`;

/** O custo médio depois de uma entrada (a média ponderada; saldo zero ou negativo não entra na conta). */
export function mediaDaEntrada(saldo: number, medio: number, quantidade: number, custo: number): number {
  const base = Math.max(saldo, 0);
  return r6((base * medio + quantidade * custo) / (base + quantidade));
}
/**
 * O custo médio depois de desfazer uma entrada: o de antes dela, se nada mexeu na média desde então; senão, tira o valor que ela pôs. Sem saldo
 * que sobre, a média fica.
 */
export function mediaDoEstorno(saldo: number, medio: number, quantidade: number, custo: number, entrada?: { antes?: number; depois: number }): number {
  if (entrada?.antes !== undefined && Math.abs(entrada.depois - medio) < 0.000001) return entrada.antes;
  const sobra = saldo - quantidade;
  const valor = saldo * medio - quantidade * custo;
  return sobra > 0 && valor >= 0 ? r6(valor / sobra) : medio;
}

/**
 * Os movimentos de uma origem ainda sem estorno: o contrário com a mesma quantidade anula o anterior da mesma chave. Vale para o estorno do
 * ERP e para o do Elevor, que não aponta para o original.
 */
export function semEstorno(movimentos: MovimentoKardex[]): MovimentoKardex[] {
  const pilhas = new Map<string, MovimentoKardex[]>();
  for (const m of [...movimentos].sort((a, b) => a.seq - b.seq)) {
    const pilha = pilhas.get(m.chave) ?? [];
    const k = pilha.map((x) => x.tipo !== m.tipo && Math.abs(x.quantidade - m.quantidade) < 0.0001).lastIndexOf(true);
    if (k >= 0) pilha.splice(k, 1); else pilha.push(m);
    pilhas.set(m.chave, pilha);
  }
  return [...pilhas.values()].flat().sort((a, b) => a.seq - b.seq);
}
/** O pedido que desfaz um movimento, na data de hoje. */
export const pedidoDeEstorno = (m: MovimentoKardex, data: string, motivo: string): PedidoEstoque => ({
  empresa: m.empresa, produto: m.produto, tipoEstoque: m.tipoEstoque, terceiro: m.terceiro, data, origem: m.origem, pessoa: m.pessoa,
  tipo: m.tipo === 'E' ? 'S' : 'E', quantidade: m.quantidade, custo: m.custo, observacao: `Estorno: ${motivo}`.slice(0, 200), estornoDe: m,
});

/**
 * Lê o que os pedidos precisam e faz as contas, na ordem deles. Devolve os movimentos e o `gravar`, para quem chama fazer as próprias leituras
 * antes (o Firestore não lê depois de gravar na mesma transação).
 */
export async function prepararEstoque(t: TransacaoEstoque, uid: string, pedidos: PedidoEstoque[], regras: RegrasEstoque): Promise<{ movimentos: MovimentoKardex[]; gravar: () => void }> {
  const codigos = [...new Set(pedidos.map((p) => p.produto))];
  const produtos = new Map((await Promise.all(codigos.map(async (c) => [c, await t.lerProduto(c)] as const))));
  for (const [c, p] of produtos) if (!p) falha(`Não existe o produto ${c}.`);
  for (const p of pedidos) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data)) falha('Data do movimento inválida.');
    if (p.data > regras.hoje) falha('O movimento de estoque não pode ser depois de hoje.');
    if (p.data <= regras.fechadoAte) falha(`O estoque está fechado até ${dataBr(regras.fechadoAte)}: lance numa data depois dessa.`);
    if (!TIPOS_ESTOQUE.includes(p.tipoEstoque)) falha('Tipo de estoque inválido.');
    if (p.tipoEstoque === '3' && !p.terceiro) falha('No estoque Retirado, informe o cliente dono do estoque.');
  }
  // A menor data pedida de cada chave: os movimentos depois dela podem precisar de correção.
  const desde = new Map<string, string>();
  for (const p of pedidos) { const c = chaveEstoque(p); if (!desde.has(c) || p.data < desde.get(c)!) desde.set(c, p.data); }
  const posteriores = new Map((await Promise.all([...desde].map(async ([c, d]) => [c, d < regras.hoje ? await t.lerPosteriores(c, d) : []] as const)))
    .map(([c, l]) => [c, l.map((m) => ({ ...m }))]));
  if ([...posteriores.values()].some((l) => l.length > MAXIMO_POSTERIORES)) falha(`Há mais de ${MAXIMO_POSTERIORES} movimentos depois desta data: lance numa data mais recente.`);
  const partes = [...new Set(codigos.flatMap((c) => [parteDoIndice(c), `estoque-${Number(c) % PARTES_ESTOQUE}`]))];
  const indices = new Map(await Promise.all(partes.map(async (n) => [n, await t.lerIndice(n)] as const)));
  let proximo = (await t.lerContadorKardex()) ?? NUMERACAO_INICIAL;

  const linhas = new Map(codigos.map((c) => [c, (produtos.get(c)!.estoques ?? []).map((l) => ({ ...l }))]));
  const feitos: MovimentoKardex[] = [];
  const corrigidos = new Map<string, number>();
  for (const p of pedidos) {
    const chave = chaveEstoque(p);
    const terceiro = chave.split('|')[3];
    const doProduto = linhas.get(p.produto)!;
    let linha = doProduto.find((l) => l.empresa === p.empresa && l.tipo === p.tipoEstoque && (l.cliente ?? '') === terceiro);
    if (!linha) {
      linha = { empresa: p.empresa, tipo: p.tipoEstoque, cliente: terceiro, saldo: 0, custo: 0, custoMedio: 0, minimo: 0, maximo: 0, ultimaEntrada: '', ultimaSaida: '', ultimaCompra: '' };
      doProduto.push(linha);
    }
    const depois = posteriores.get(chave)!.filter((m) => m.data > p.data);
    const saldoNaData = r4(linha.saldo - depois.reduce((s, m) => s + comSinal(m), 0));
    let { tipo, quantidade } = p;
    if (p.saldoContado !== undefined) {
      const diferenca = r4(p.saldoContado - saldoNaData);
      if (!diferenca) continue;
      tipo = diferenca > 0 ? 'E' : 'S';
      quantidade = Math.abs(diferenca);
    }
    quantidade = r4(quantidade ?? 0);
    if (!tipo || !(quantidade > 0)) falha('A quantidade do movimento de estoque precisa ser maior que zero.');
    const novo = r4(linha.saldo + (tipo === 'E' ? quantidade : -quantidade));
    if (tipo === 'S' && novo < 0 && !p.estornoDe && regras.bloqueiaNegativo.has(p.empresa)) {
      falha(`Sem saldo de ${p.produto} - ${produtos.get(p.produto)!.descricao ?? ''}: há ${fmt(linha.saldo)} e sairiam ${fmt(quantidade)}. A empresa bloqueia estoque negativo.`);
    }
    const informado = typeof p.custo === 'function' ? p.custo(feitos) : p.custo;
    const custo = r6(tipo === 'S' && !p.estornoDe ? linha.custoMedio : informado ?? linha.custoMedio);
    const antes = linha.custoMedio;
    if (tipo === 'E' && informado !== undefined) linha.custoMedio = mediaDaEntrada(linha.saldo, linha.custoMedio, quantidade, custo);
    if (tipo === 'S' && p.estornoDe) linha.custoMedio = mediaDoEstorno(linha.saldo, linha.custoMedio, quantidade, custo, { antes: p.estornoDe.custoMedioAntes, depois: p.estornoDe.custoMedioApos });
    if (tipo === 'E' && !p.estornoDe && informado !== undefined) linha.custo = custo;
    linha.saldo = novo;
    if (!p.estornoDe) {
      if (tipo === 'E') linha.ultimaEntrada = p.data > linha.ultimaEntrada ? p.data : linha.ultimaEntrada;
      else linha.ultimaSaida = p.data > linha.ultimaSaida ? p.data : linha.ultimaSaida;
    }
    const m: MovimentoKardex = {
      codigo: String(proximo), seq: proximo, empresa: p.empresa, produto: p.produto, tipoEstoque: p.tipoEstoque, ...(terceiro ? { terceiro } : {}), chave, data: p.data, tipo: tipo!,
      quantidade, saldoApos: r4(saldoNaData + (tipo === 'E' ? quantidade : -quantidade)), custo, custoMedioApos: linha.custoMedio,
      ...(tipo === 'E' && linha.custoMedio !== antes ? { custoMedioAntes: antes } : {}), origem: p.origem,
      ...(p.pessoa ? { pessoa: p.pessoa } : {}), ...(p.observacao ? { observacao: p.observacao } : {}), ...(p.saldoContado !== undefined ? { saldoInformado: p.saldoContado } : {}),
      ...(p.estornoDe ? { estornoDe: p.estornoDe.codigo } : {}), criadoPor: uid,
    };
    proximo += 1;
    for (const x of depois) { x.saldoApos = r4(x.saldoApos + comSinal(m)); if (!feitos.includes(x)) corrigidos.set(x.codigo, x.saldoApos); }
    feitos.push(m);
    posteriores.get(chave)!.push(m);
  }

  const gravar = () => {
    if (!feitos.length) return;
    for (const m of feitos) t.gravarMovimento(m);
    for (const [c, saldo] of corrigidos) t.corrigirSaldo(c, saldo);
    const mexidos = [...new Set(feitos.map((m) => m.produto))];
    for (const c of mexidos) {
      const estoques = linhas.get(c)!;
      t.gravarEstoques(c, estoques);
      const [nomeProduto, nomeEstoque] = [parteDoIndice(c), `estoque-${Number(c) % PARTES_ESTOQUE}`];
      indices.set(nomeProduto, indices.get(nomeProduto)!.map((i) => (String(i.codigo) === c ? entradaIndice({ ...produtos.get(c)!, estoques }) : i)));
      const outros = indices.get(nomeEstoque)!;
      const onde = outros.findIndex((i) => String(i.produto) === c);
      const semEle = outros.filter((i) => String(i.produto) !== c);
      semEle.splice(onde < 0 ? semEle.length : onde, 0, ...estoques.filter((l) => l.saldo || l.minimo || l.maximo).map((l) => ({ produto: c, ...l })));
      indices.set(nomeEstoque, semEle);
    }
    for (const n of new Set(mexidos.flatMap((c) => [parteDoIndice(c), `estoque-${Number(c) % PARTES_ESTOQUE}`]))) t.gravarIndice(n, indices.get(n)!);
    t.gravarContadorKardex(proximo);
  };
  return { movimentos: feitos, gravar };
}

// ---------------- Firestore

/** A parte do estoque de uma transação do Firestore, para as Functions que usam o motor. */
export function transacaoEstoque(tx: Transaction): TransacaoEstoque {
  const contador = db.collection('erp-contadores').doc('kardex');
  return {
    async lerProduto(c) {
      const s = await tx.get(db.collection('erp-produtos').doc(c));
      return s.exists ? (s.data() as ProdutoEstoque) : null;
    },
    async lerContadorKardex() {
      const n = Number((await tx.get(contador)).get('proximo'));
      return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
    },
    async lerPosteriores(chave, data) {
      const s = await tx.get(db.collection('erp-kardex').where('chave', '==', chave).where('data', '>', data).orderBy('data').orderBy('seq').limit(MAXIMO_POSTERIORES + 1));
      return s.docs.map((d) => d.data() as MovimentoKardex);
    },
    async lerIndice(nome) {
      const itens = (await tx.get(db.collection('erp-indices').doc(nome))).get('itens');
      return Array.isArray(itens) ? (itens as AnyRecord[]) : [];
    },
    // create: um código de movimento já usado faz a transação falhar, em vez de trocar o movimento.
    gravarMovimento(m) { tx.create(db.collection('erp-kardex').doc(m.codigo), { ...m, criadoEm: FieldValue.serverTimestamp() }); },
    corrigirSaldo(c, saldoApos) { tx.update(db.collection('erp-kardex').doc(c), { saldoApos }); },
    gravarEstoques(produto, estoques) { tx.update(db.collection('erp-produtos').doc(produto), { estoques }); },
    gravarIndice(nome, itens) { tx.set(db.collection('erp-indices').doc(nome), { itens }, { merge: true }); },
    gravarContadorKardex(proximo) { tx.set(contador, { proximo }, { merge: true }); },
  };
}

/** Os movimentos de uma origem (a OP, o acerto), para desfazer. */
export async function movimentosDaOrigem(tx: Transaction, tipo: OrigemEstoque['tipo'], codigo: string): Promise<MovimentoKardex[]> {
  const s = await tx.get(db.collection('erp-kardex').where('origem.tipo', '==', tipo).where('origem.codigo', '==', codigo));
  return s.docs.map((d) => d.data() as MovimentoKardex);
}

export const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const FECHADO_ATE_PADRAO = '2026-03-18';
/** O dia do fechamento e as empresas que bloqueiam estoque negativo. */
export async function lerRegrasEstoque(): Promise<{ regras: Omit<RegrasEstoque, 'hoje'>; empresas: Set<string> }> {
  const [parametros, empresas] = await Promise.all(['parametros', 'empresas'].map((n) => db.collection('erp-catalogos').doc(n).get()));
  const itens = (Array.isArray(empresas.get('itens')) ? empresas.get('itens') : []) as AnyRecord[];
  const fechadoAte = parametros.get('estoque.fechadoAte');
  return {
    regras: {
      fechadoAte: typeof fechadoAte === 'string' && fechadoAte ? fechadoAte : FECHADO_ATE_PADRAO,
      bloqueiaNegativo: new Set(itens.filter((e) => ['1', 'true'].includes(String(e.bloquearEstoqueNegativo ?? ''))).map((e) => String(e.codigo))),
    },
    empresas: new Set(itens.map((e) => String(e.codigo))),
  };
}

import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { hojeBrasilia, r4 } from './erpEstoqueMotor.js';
import { entradaPedido, type FasePedido, type ItemPedido, type Pedido } from './erpPedidos.js';
import { dataValida } from './erpTitulos.js';

// Expedições (cargas) do ERP (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#gravação-da-expedição): gravar, finalizar ou
// reabrir, a chegada e excluir. A carga leva o que falta entregar dos pedidos de venda; Finalizar soma o entregue no item (e na fase) do
// pedido, e Reabrir tira. No começo, só adm2.
// - Não mexe no estoque: como no Elevor, quem dá a saída é a nota (a do ERP do Samuel saía na expedição; com a nota, sairia em dobro).
// - "Em carga" é o que está nas outras expedições abertas: a soma nunca passa do que falta entregar.
// - A carga pode levar pedido de outra empresa, como no Elevor: a tela avisa, porque a nota sai pela empresa da carga.
// - O código é o número que a equipe vê e continua a sequência do Elevor (escolha K).
type AnyRecord = Record<string, unknown>;

export type LinhaCarga = AnyRecord & { pedido: string; item: number; produto: string; quantidade: number; nota?: string; pavimento?: string; fase?: string; subfase?: string };
export type Expedicao = AnyRecord & {
  codigo: string; data: string; status: 'aberta' | 'finalizada'; empresa: string; transportador?: string; placa?: string; dataSaida?: string; dataChegada?: string; horaChegada?: string;
  dataFechamento?: string; itens: LinhaCarga[]; pedidos: string[];
};
export type CatalogosExpedicao = { empresas: Set<string>; funcionarios: Set<string>; semExpedicao: Set<string> };

const MAXIMO_LINHAS = 200;
const MAXIMO_PEDIDOS = 30;
const FRETES = ['0', '1', '2', '3', '4', '9'];
const lista = (v: unknown) => (Array.isArray(v) ? (v as AnyRecord[]) : []);
const codigo = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? v.trim() : '');
const linhaDeTexto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const textoLivre = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const semVazios = <T extends AnyRecord>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined)) as T;
const horaValida = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
const chaveFase = (x: AnyRecord) => `${x.pavimento ?? ''}|${x.fase ?? ''}|${x.subfase ?? ''}`;
const temFase = (x: AnyRecord) => Boolean(x.pavimento || x.fase || x.subfase);
const chaveLinha = (l: AnyRecord) => `${l.pedido}|${l.item}|${chaveFase(l)}`;

/** O cabeçalho e as linhas conferidos (sem os pedidos, que a transação lê); um texto diz o problema. */
export function conferirExpedicao(bruto: unknown, c: CatalogosExpedicao, antes: Expedicao | null, hoje: string): { cabecalho: AnyRecord; linhas: LinhaCarga[] } | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Expedição inválida.';
  const b = bruto as AnyRecord;
  const empresa = codigo(b.empresa);
  if (!c.empresas.has(empresa)) return 'Escolha a empresa.';
  const data = String(b.data || hoje);
  if (!dataValida(data)) return 'Data inválida.';
  const dataSaida = String(b.dataSaida ?? '');
  if (dataSaida && !dataValida(dataSaida)) return 'Data de saída inválida.';
  const modalidadeFrete = codigo(b.modalidadeFrete);
  if (modalidadeFrete && !FRETES.includes(modalidadeFrete)) return 'Tipo de frete inválido.';
  const funcionario = codigo(b.funcionario);
  if (funcionario && !c.funcionarios.has(funcionario) && antes?.funcionario !== funcionario) return 'Funcionário desconhecido.';
  const ufPlaca = linhaDeTexto(b.ufPlaca, 2).toUpperCase();
  if (ufPlaca && !/^[A-Z]{2}$/.test(ufPlaca)) return 'UF da placa inválida.';

  const brutas = lista(b.itens);
  if (!brutas.length) return 'A expedição precisa de pelo menos um item.';
  if (brutas.length > MAXIMO_LINHAS) return `A expedição pode ter até ${MAXIMO_LINHAS} linhas.`;
  const deAntes = new Map((antes?.itens ?? []).map((l) => [chaveLinha(l), l]));
  const linhas: LinhaCarga[] = [];
  for (const [k, l] of brutas.entries()) {
    const r = `Linha ${k + 1}`;
    const [pedido, quantidade] = [codigo(l.pedido), l.quantidade];
    if (!pedido || !Number.isInteger(l.item) || (l.item as number) <= 0) return `${r}: escolha o item do pedido.`;
    if (typeof quantidade !== 'number' || !Number.isFinite(quantidade) || quantidade > 1e9 || !(r4(quantidade) > 0)) return `${r}: informe a quantidade.`;
    const nova = { pedido, item: l.item as number, pavimento: codigo(l.pavimento), fase: codigo(l.fase), subfase: codigo(l.subfase) };
    if (linhas.some((x) => chaveLinha(x) === chaveLinha(nova))) return `${r}: o item ${nova.item} do pedido ${pedido} está repetido na carga.`;
    linhas.push(semVazios({ ...(deAntes.get(chaveLinha(nova)) ?? {}), ...nova, produto: '', quantidade: r4(quantidade) }) as LinhaCarga);
  }
  // A linha com nota fica como está: a nota se cancela antes.
  const mexida = (antes?.itens ?? []).find((l) => l.nota && linhas.find((x) => chaveLinha(x) === chaveLinha(l))?.quantidade !== l.quantidade);
  if (mexida) return `O item ${mexida.item} do pedido ${mexida.pedido} já está na nota ${mexida.nota}: cancele a nota antes de tirá-lo ou mudar a quantidade.`;
  if (new Set(linhas.map((l) => l.pedido)).size > MAXIMO_PEDIDOS) return `A expedição pode levar até ${MAXIMO_PEDIDOS} pedidos.`;
  return {
    cabecalho: {
      empresa, data, dataSaida, modalidadeFrete, transportador: codigo(b.transportador), placa: linhaDeTexto(b.placa, 10).toUpperCase(), ufPlaca, funcionario, motorista: linhaDeTexto(b.motorista, 100),
      mensagemNota: textoLivre(b.mensagemNota, 2000), observacao: textoLivre(b.observacao, 2000),
    },
    linhas,
  };
}

/**
 * O que impede a carga de levar estas linhas: o pedido, o que falta entregar do item e a quantidade da fase. `outras` são as cargas dos
 * mesmos pedidos sem esta. As linhas que já estavam na carga e não cresceram passam, mesmo que o Elevor as tenha deixado acima.
 */
export function problemaDaCarga(linhas: LinhaCarga[], pedidos: Map<string, Pedido | null>, outras: Expedicao[], semExpedicao: Set<string>, antes: LinhaCarga[] = []): string {
  const deAntes = new Map(antes.map((l) => [chaveLinha(l), l.quantidade]));
  const soma = (cargas: Expedicao[], serve: (l: LinhaCarga) => boolean) => r4(cargas.flatMap((x) => x.itens ?? []).filter(serve).reduce((s, l) => s + l.quantidade, 0));
  const abertas = outras.filter((x) => x.status === 'aberta');
  for (const l of linhas) {
    const p = pedidos.get(l.pedido);
    const r = `Pedido ${l.pedido}, item ${l.item}`;
    if (!p) return `Não existe o pedido ${l.pedido}.`;
    if (p.situacao === 'cancelado') return `O pedido ${l.pedido} está cancelado.`;
    if (p.tipo !== 'V') return `O pedido ${l.pedido} é de compra: a expedição leva só pedidos de venda.`;
    const i = p.itens?.find((x) => x.item === l.item);
    if (!i) return `${r}: não existe no pedido.`;
    if (l.quantidade <= (deAntes.get(chaveLinha(l)) ?? -1) + 1e-6) continue;
    if (semExpedicao.has(p.status)) return `O status do pedido ${l.pedido} não permite expedição.`;
    const doItem = (x: LinhaCarga) => x.pedido === l.pedido && x.item === l.item;
    const daCarga = r4(linhas.filter(doItem).reduce((s, x) => s + x.quantidade, 0));
    const falta = r4(Math.max(0, i.quantidade - (i.entregue ?? 0) - soma(abertas, doItem)));
    if (daCarga > falta + 1e-6) return `${r}: a carga (${fmt(daCarga)}) passa do que falta entregar (${fmt(falta)}).`;
    if (!temFase(l)) continue;
    const f = i.fases?.find((x) => chaveFase(x) === chaveFase(l));
    if (!f) return `${r}: a fase não é deste item.`;
    const cabe = r4(Math.max(0, f.quantidade - soma(outras, (x) => doItem(x) && chaveFase(x) === chaveFase(l))));
    if (l.quantidade > cabe + 1e-6) return `${r}: a carga (${fmt(l.quantidade)}) passa do que falta da fase (${fmt(cabe)}).`;
  }
  return '';
}

/** O pedido com o entregue da carga somado (sinal 1) ou tirado (−1), no item e na fase; um texto diz por que não dá. */
export function comEntrega(p: Pedido, linhas: LinhaCarga[], sinal: 1 | -1): Pedido | string {
  const itens = p.itens.map((i): ItemPedido => ({ ...i, ...(i.fases ? { fases: i.fases.map((f): FasePedido => ({ ...f })) } : {}) }));
  for (const l of linhas.filter((x) => x.pedido === p.codigo)) {
    const i = itens.find((x) => x.item === l.item);
    if (!i) return `Pedido ${p.codigo}: não existe o item ${l.item}.`;
    const novo = r4((i.entregue ?? 0) + sinal * l.quantidade);
    if (sinal < 0 && novo < -1e-6) return `Pedido ${p.codigo}, item ${l.item}: o entregue (${fmt(i.entregue ?? 0)}) é menor que o da carga (${fmt(l.quantidade)}).`;
    i.entregue = Math.max(0, novo);
    const f = i.fases?.find((x) => temFase(l) && chaveFase(x) === chaveFase(l));
    // O Elevor deixou o entregue das fases zerado: ao tirar, não passa de zero.
    if (f) f.entregue = Math.max(0, r4((f.entregue ?? 0) + sinal * l.quantidade));
  }
  return { ...p, itens };
}

/** A entrada no índice compacto (a mesma da limpeza, em limpezaComercial.ts). */
export const entradaExpedicao = (x: Expedicao) => ({
  codigo: x.codigo, data: x.data, empresa: x.empresa ?? '', status: x.status, placa: x.placa ?? '', transportador: x.transportador ?? '', pedidos: x.pedidos,
  quantidade: r4(x.itens.reduce((s, l) => s + l.quantidade, 0)),
});

export interface TransacaoExpedicoes {
  lerExpedicao(codigo: string): Promise<Expedicao | null>;
  lerPedido(codigo: string): Promise<Pedido | null>;
  /** As cargas que levam algum destes pedidos. */
  lerCargas(pedidos: string[]): Promise<Expedicao[]>;
  lerNota(codigo: string): Promise<AnyRecord | null>;
  existePessoa(codigo: string): Promise<boolean>;
  lerIndice(nome: 'expedicoes' | 'pedidos'): Promise<AnyRecord[]>;
  lerContador(): Promise<number | null>;
  gravarExpedicao(x: Expedicao, uid: string): void;
  apagarExpedicao(codigo: string): void;
  gravarItensDoPedido(codigo: string, itens: ItemPedido[], uid: string): void;
  gravarIndice(nome: 'expedicoes' | 'pedidos', itens: AnyRecord[]): void;
  gravarContador(proximo: number): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpExpedicoesStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<CatalogosExpedicao>;
  transacao<T>(fn: (t: TransacaoExpedicoes) => Promise<T>): Promise<T>;
}

export function createErpExpedicoesService(store: ErpExpedicoesStore, hoje = hojeBrasilia) {
  const entrar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-comercial')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return uid;
  };
  const codigoDe = (data: unknown) => {
    const c = codigo((data as AnyRecord | null)?.codigo);
    if (!c) throw new HttpsError('invalid-argument', 'Expedição inválida.');
    return c;
  };
  const recusar = (mensagem: string) => { if (mensagem) throw new HttpsError('failed-precondition', mensagem); };
  const lerExistente = async (t: TransacaoExpedicoes, cod: string) => {
    const x = await t.lerExpedicao(cod);
    if (!x) throw new HttpsError('not-found', `Não existe a expedição ${cod}.`);
    return { ...x, itens: x.itens ?? [], pedidos: x.pedidos ?? [] };
  };
  const lerPedidos = async (t: TransacaoExpedicoes, codigos: string[]) => new Map(await Promise.all(codigos.map(async (c) => [c, await t.lerPedido(c)] as const)));
  const noIndice = (itens: AnyRecord[], entrada: AnyRecord) => [entrada, ...itens.filter((i) => String(i.codigo) !== entrada.codigo)].sort((a, b) => Number(b.codigo) - Number(a.codigo));

  /** Grava a carga nova ou os dados de uma aberta. */
  const gravar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const catalogos = await store.catalogos();
    const existente = codigo((data as AnyRecord | null)?.codigo);
    return store.transacao(async (t) => {
      const antes = existente ? await lerExistente(t, existente) : null;
      if (antes?.status === 'finalizada') recusar('A expedição está finalizada: reabra antes de alterar.');
      const c = conferirExpedicao(data, catalogos, antes, hoje());
      if (typeof c === 'string') throw new HttpsError('invalid-argument', c);
      const { transportador } = c.cabecalho as { transportador: string };
      if (transportador && transportador !== antes?.transportador && !(await t.existePessoa(transportador))) recusar(`Não existe o transportador ${transportador}.`);
      const codigos = [...new Set(c.linhas.map((l) => l.pedido))];
      const pedidos = await lerPedidos(t, codigos);
      const outras = (await t.lerCargas(codigos)).filter((x) => x.codigo !== existente);
      recusar(problemaDaCarga(c.linhas, pedidos, outras, catalogos.semExpedicao, antes?.itens));
      const itens = c.linhas.map((l) => ({ ...l, produto: pedidos.get(l.pedido)!.itens.find((i) => i.item === l.item)!.produto }));
      const indice = await t.lerIndice('expedicoes');
      const proximo = antes ? 0 : Math.max((await t.lerContador()) ?? 1, ...indice.map((i) => Number(i.codigo) + 1));
      const x = semVazios({ ...(antes ?? {}), codigo: antes?.codigo ?? String(proximo), status: 'aberta', ...c.cabecalho, itens, pedidos: codigos } as unknown as Expedicao);
      t.gravarExpedicao(x, quem);
      t.gravarIndice('expedicoes', noIndice(indice, entradaExpedicao(x)));
      if (!antes) t.gravarContador(proximo + 1);
      const total = (l: LinhaCarga[]) => r4(l.reduce((s, i) => s + i.quantidade, 0));
      t.gravarHistorico({
        uid: quem, colecao: 'erp-expedicoes', codigo: x.codigo, acao: antes ? 'alteracao' : 'inclusao',
        mudancas: { itens: { ...(antes ? { antes: antes.itens.length } : {}), depois: itens.length }, quantidade: { ...(antes ? { antes: total(antes.itens) } : {}), depois: total(itens) } },
      });
      return { codigo: x.codigo };
    });
  };

  /** Finaliza a carga aberta (o entregue entra nos pedidos) ou reabre a finalizada sem nota (o entregue sai). */
  const mudarSituacao = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    const reabrir = (data as AnyRecord).reabrir === true;
    const { semExpedicao } = await store.catalogos();
    return store.transacao(async (t) => {
      const x = await lerExistente(t, cod);
      if (reabrir !== (x.status === 'finalizada')) recusar(reabrir ? 'A expedição não está finalizada.' : 'A expedição já está finalizada.');
      if (!x.itens.length) recusar('A expedição não tem itens.');
      const codigos = [...new Set(x.itens.map((l) => l.pedido))];
      if (reabrir) {
        for (const n of new Set(x.itens.map((l) => l.nota).filter((v): v is string => Boolean(v)))) {
          const nota = await t.lerNota(n);
          if (nota && nota.situacao !== 'cancelada') recusar(`A carga já tem a nota ${String(nota.numero ?? n)}: cancele a nota antes de reabrir.`);
        }
      }
      const pedidos = await lerPedidos(t, codigos);
      // Ao finalizar, confere de novo: o pedido pode ter mudado depois que a carga foi montada.
      if (!reabrir) recusar(problemaDaCarga(x.itens, pedidos, (await t.lerCargas(codigos)).filter((o) => o.codigo !== cod), semExpedicao));
      const depois = codigos.map((c) => {
        const p = pedidos.get(c);
        if (!p) throw new HttpsError('failed-precondition', `Não existe o pedido ${c}.`);
        const r = comEntrega(p, x.itens, reabrir ? -1 : 1);
        if (typeof r === 'string') throw new HttpsError('failed-precondition', r);
        return r;
      });
      const indice = await t.lerIndice('expedicoes');
      const indicePedidos = await t.lerIndice('pedidos');
      const carga: Expedicao = { ...x, status: reabrir ? 'aberta' : 'finalizada', dataFechamento: hoje() };
      if (reabrir) { delete carga.dataFechamento; delete carga.dataChegada; delete carga.horaChegada; }
      t.gravarExpedicao(carga, quem);
      t.gravarIndice('expedicoes', noIndice(indice, entradaExpedicao(carga)));
      for (const p of depois) t.gravarItensDoPedido(p.codigo, p.itens, quem);
      const novos = new Map(depois.map((p) => [p.codigo, p]));
      t.gravarIndice('pedidos', indicePedidos.map((e) => { const p = novos.get(String(e.codigo)); return p ? entradaPedido(p, String(e.nomeCliente ?? '')) : e; }));
      t.gravarHistorico({ uid: quem, colecao: 'erp-expedicoes', codigo: cod, acao: 'alteracao', mudancas: { status: { antes: x.status, depois: carga.status } }, pedidos: codigos });
      return { codigo: cod };
    });
  };

  /** A saída e a chegada da carga finalizada: com a saída e sem a chegada, ela aparece em Notas em Trânsito. */
  const registrarChegada = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    const b = data as AnyRecord;
    const [dataSaida, dataChegada, horaChegada] = [String(b.dataSaida ?? ''), String(b.dataChegada ?? ''), String(b.horaChegada ?? '')];
    for (const [d, nome] of [[dataSaida, 'saída'], [dataChegada, 'chegada']]) {
      if (d && !dataValida(d)) throw new HttpsError('invalid-argument', `Data de ${nome} inválida.`);
      if (d > hoje()) throw new HttpsError('invalid-argument', `A data de ${nome} não pode ser depois de hoje.`);
    }
    if (dataChegada && dataSaida && dataChegada < dataSaida) throw new HttpsError('invalid-argument', 'A data de chegada não pode ser antes da saída.');
    if (horaChegada && (!dataChegada || !horaValida(horaChegada))) throw new HttpsError('invalid-argument', dataChegada ? 'Hora de chegada inválida.' : 'Informe a data de chegada.');
    return store.transacao(async (t) => {
      const x = await lerExistente(t, cod);
      if (x.status !== 'finalizada') recusar('A chegada só vale para a expedição finalizada.');
      t.gravarExpedicao(semVazios({ ...x, dataSaida, dataChegada, horaChegada }), quem);
      const mudou = (antes: unknown, depois: string) => ({ ...(antes ? { antes } : {}), ...(depois ? { depois } : {}) });
      t.gravarHistorico({ uid: quem, colecao: 'erp-expedicoes', codigo: cod, acao: 'alteracao', mudancas: { dataSaida: mudou(x.dataSaida, dataSaida), dataChegada: mudou(x.dataChegada, dataChegada) } });
      return { codigo: cod };
    });
  };

  /** Exclui a carga aberta. */
  const excluir = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    return store.transacao(async (t) => {
      const x = await lerExistente(t, cod);
      if (x.status !== 'aberta') recusar('A expedição está finalizada: reabra antes de excluir.');
      const nota = x.itens.find((l) => l.nota)?.nota;
      if (nota) recusar(`A carga já tem a nota ${nota}: cancele a nota antes de excluir.`);
      const indice = await t.lerIndice('expedicoes');
      t.apagarExpedicao(cod);
      t.gravarIndice('expedicoes', indice.filter((i) => String(i.codigo) !== cod));
      t.gravarHistorico({ uid: quem, colecao: 'erp-expedicoes', codigo: cod, acao: 'exclusao', mudancas: {}, antes: x });
      return { codigo: cod };
    });
  };

  return { gravar, mudarSituacao, registrarChegada, excluir };
}

const service = createErpExpedicoesService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const [empresas, funcionarios, status] = (await db.getAll(...['empresas', 'vendedores', 'status-pedido'].map((n) => db.collection('erp-catalogos').doc(n)))).map((s) => lista(s.get('itens')));
    const codigos = (l: AnyRecord[]) => new Set(l.map((i) => String(i.codigo)));
    return { empresas: codigos(empresas), funcionarios: codigos(funcionarios), semExpedicao: codigos(status.filter((s) => ['1', 'true'].includes(String(s.naoPermiteExpedicao ?? '')))) };
  },
  transacao: (fn) => db.runTransaction(async (tx) => {
    const agora = () => FieldValue.serverTimestamp();
    const cargas = db.collection('erp-expedicoes');
    const contador = db.collection('erp-contadores').doc('expedicoes');
    const indice = (nome: string) => db.collection('erp-indices').doc(nome);
    const ler = async (colecao: string, c: string) => { const s = await tx.get(db.collection(colecao).doc(c)); return s.exists ? (s.data() as AnyRecord) : null; };
    return fn({
      lerExpedicao: (c) => ler('erp-expedicoes', c) as Promise<Expedicao | null>,
      lerPedido: (c) => ler('erp-pedidos', c) as Promise<Pedido | null>,
      // Até 30 pedidos por carga, o máximo do array-contains-any.
      lerCargas: async (pedidos) => (await tx.get(cargas.where('pedidos', 'array-contains-any', pedidos))).docs.map((d) => d.data() as Expedicao),
      lerNota: (c) => ler('erp-notas', c),
      existePessoa: async (c) => Boolean(await ler('erp-pessoas', c)),
      lerIndice: async (nome) => lista((await tx.get(indice(nome))).get('itens')),
      async lerContador() {
        const n = Number((await tx.get(contador)).get('proximo'));
        return Number.isSafeInteger(n) && n > 0 ? n : null;
      },
      gravarExpedicao(x, uid) { tx.set(cargas.doc(x.codigo), { ...x, atualizadoPor: uid, atualizadoEm: agora() }); },
      apagarExpedicao(c) { tx.delete(cargas.doc(c)); },
      gravarItensDoPedido(c, itens, uid) { tx.update(db.collection('erp-pedidos').doc(c), { itens, atualizadoPor: uid, atualizadoEm: agora() }); },
      gravarIndice(nome, itens) { tx.set(indice(nome), { itens }, { merge: true }); },
      gravarContador(proximo) { tx.set(contador, { proximo }, { merge: true }); },
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
    });
  }),
});

const opcoes = { region: 'southamerica-east1' };
export const erpExpedicaoGravar = onCall(opcoes, (request) => service.gravar(request.auth?.uid, request.data));
export const erpExpedicaoSituacao = onCall(opcoes, (request) => service.mudarSituacao(request.auth?.uid, request.data));
export const erpExpedicaoChegada = onCall(opcoes, (request) => service.registrarChegada(request.auth?.uid, request.data));
export const erpExpedicaoExcluir = onCall(opcoes, (request) => service.excluir(request.auth?.uid, request.data));

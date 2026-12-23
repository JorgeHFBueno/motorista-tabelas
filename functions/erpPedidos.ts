import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { r4, r6 } from './erpEstoqueMotor.js';
import { dataValida, r2 } from './erpTitulos.js';

// Pedidos de venda e de compra do ERP (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md): gravar, mudar o status, cancelar ou
// reativar e excluir, com as regras do ERP do Samuel (rotas_pedidos.ts). Numa transação, grava o pedido, o índice (erp-indices/pedidos) e o
// histórico. O pedido não mexe no estoque nem no financeiro: isso é da OP, da expedição e da nota. No começo, só adm2.
// - O código é o número que a equipe vê, numa sequência só (no Elevor os dois são iguais nos 821): o pedido novo a continua.
// - A alteração guarda o que a tela não mostra (tabela de preço, componentes, cheque, origem) e nunca mexe no entregue nem no faturado.
// - Item ou fase com OP, carga, entrega ou nota não sai do pedido, e a quantidade não fica abaixo do entregue.
// - Cada troca de status vira uma interação (escolha I), com quem e quando.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

export type FasePedido = { pavimento: string; fase: string; subfase: string; quantidade: number; entregue: number };
export type ItemPedido = AnyRecord & {
  item: number; produto: string; quantidade: number; valorUnitario: number; valorTotal: number; desconto?: number; entregue: number; faturado: number; dataEntrega?: string;
  observacao?: string; formulacao?: string; fases?: FasePedido[];
};
export type Pagamento = AnyRecord & { forma: string; valor: number; vencimento?: string; banco?: string; condicao?: string; observacao?: string; titulo?: string; adiantamento?: string };
export type Pedido = AnyRecord & {
  codigo: string; numero: string; tipo: 'V' | 'C'; status: string; situacao: 'normal' | 'cancelado'; motivoCancelamento?: string; data: string; valor: number; empresa: string; cliente: string;
  dataEntrega?: string; vendedor?: string; centro?: string; subcentro?: string; transportador?: string; itens: ItemPedido[]; pagamentos: Pagamento[]; interacoes?: AnyRecord[];
  /** Só nos que vieram do Elevor. */
  importadoEm?: unknown;
};
export type CatalogosPedido = {
  empresas: Map<string, Item>; status: Map<string, AnyRecord>; vendedores: Map<string, Item>; naturezas: Map<string, Item>; centros: Map<string, Item>; subcentros: Map<string, Item>;
  condicoes: Map<string, Item>; contas: Map<string, Item>; fases: Map<string, Item>;
};
export type OpDoPedido = { codigo: string; situacao: string; estoqueAtualizado: boolean; pedidos: Array<{ pedido: string; item: number }> };
export type CargaDoPedido = { codigo: string; status: string; itens?: Array<{ pedido: string; item: number; pavimento?: string; fase?: string; subfase?: string }> };

const MAXIMO_ITENS = 300;
const FORMAS = ['1', '2', '3', '4', '5'];
const FRETES = ['0', '1', '2', '3', '4', '9'];
const lista = (v: unknown) => (Array.isArray(v) ? (v as AnyRecord[]) : []);
const codigo = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? v.trim() : '');
const linhaDeTexto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const textoLivre = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** Um número de zero para cima (vazio vale zero); NaN quando não é número. */
const quantia = (v: unknown) => (v === undefined || v === null || v === '' ? 0 : typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e9 ? v : NaN);
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const semVazios = <T extends AnyRecord>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined)) as T;
/** Os campos que o zero deixa de fora do documento, como na importação. */
const semZero = (v: number) => (v ? v : undefined);
const chaveFase = (f: AnyRecord) => `${f.pavimento ?? ''}|${f.fase ?? ''}|${f.subfase ?? ''}`;
/** Centavos de uma conta: arredonda antes na 6ª casa, para 30,995 (que o computador guarda como 30,99499…) dar 31,00. */
const dinheiro = (v: number) => r2(r6(v));
const igual = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Os campos do cabeçalho que a tela manda; o resto do documento fica como estava. */
type Cabecalho = { tipo: 'V' | 'C'; empresa: string; cliente: string; data: string; status: string } & AnyRecord;

function conferirCabecalho(b: AnyRecord, c: CatalogosPedido, antes: Pedido | null, hoje: string): Cabecalho | string {
  const tipo = b.tipo === 'C' ? 'C' : 'V';
  if (antes && antes.tipo !== tipo) return 'O tipo (compra ou venda) de um pedido gravado não muda. Faça uma cópia.';
  // Um código que já estava no pedido vale, mesmo que tenha saído do catálogo.
  const conhecido = (campo: string, mapa: Map<string, unknown>) => { const v = codigo(b[campo]); return !v || mapa.has(v) || antes?.[campo] === v; };
  const empresa = codigo(b.empresa);
  if (!c.empresas.has(empresa)) return 'Escolha a empresa.';
  const cliente = codigo(b.cliente);
  if (!cliente) return `Escolha o ${tipo === 'C' ? 'fornecedor' : 'cliente'}.`;
  const status = antes ? antes.status : String(b.status ?? '');
  if (!antes && !c.status.has(status)) return 'Escolha o status.';
  for (const [campo, mapa, nome] of [
    ['vendedor', c.vendedores, 'Vendedor'], ['natureza', c.naturezas, 'Natureza de operação'], ['centro', c.centros, 'Centro de custo'], ['subcentro', c.subcentros, 'Obra (subcentro)'],
    ['condicao', c.condicoes, 'Condição de pagamento'], ['banco', c.contas, 'Banco'],
  ] as const) if (!conhecido(campo, mapa)) return `${nome}: código desconhecido.`;
  const [centro, subcentro] = [codigo(b.centro), codigo(b.subcentro)];
  if (subcentro && !centro) return 'Escolha o centro de custo da obra.';
  if (subcentro && !(antes?.centro === centro && antes?.subcentro === subcentro) && !String(c.centros.get(centro)?.subcentros ?? '').split(',').includes(subcentro)) {
    return `A obra não é do centro de custo ${c.centros.get(centro)?.descricao ?? centro}.`;
  }
  const data = String(b.data || hoje);
  if (!dataValida(data)) return 'Data inválida.';
  for (const [campo, nome] of [['dataEntrega', 'Data de entrega'], ['dataSaida', 'Data de saída']]) if (b[campo] && !dataValida(String(b[campo]))) return `${nome} inválida.`;
  const valores: Record<string, number> = {};
  for (const [campo, nome] of [['desconto', 'Desconto'], ['acrescimo', 'Acréscimo'], ['frete', 'Valor do frete'], ['descontoPontualidade', 'Desconto de pontualidade'], ['volumesQuantidade', 'Quantidade de volumes'],
    ['sequenciaEntrega', 'Sequência de entrega']]) {
    const v = quantia(b[campo]);
    if (Number.isNaN(v)) return `${nome}: valor inválido.`;
    valores[campo] = r2(v);
  }
  if (!Number.isInteger(valores.sequenciaEntrega)) return 'Sequência de entrega: use um número inteiro.';
  const forma = codigo(b.forma);
  if (forma && !FORMAS.includes(forma) && antes?.forma !== forma) return 'Forma de pagamento inválida.';
  const modalidadeFrete = codigo(b.modalidadeFrete);
  if (modalidadeFrete && !FRETES.includes(modalidadeFrete)) return 'Frete por conta: opção inválida.';
  const ufPlaca = linhaDeTexto(b.ufPlaca, 2).toUpperCase();
  if (ufPlaca && !/^[A-Z]{2}$/.test(ufPlaca)) return 'UF da placa inválida.';
  const horaSaida = linhaDeTexto(b.horaSaida, 8);
  if (horaSaida && horaSaida !== antes?.horaSaida && !/^([01]\d|2[0-3]):[0-5]\d$/.test(horaSaida)) return 'Hora de saída inválida.';
  return {
    tipo, empresa, cliente, status, data, dataEntrega: String(b.dataEntrega ?? ''), dataSaida: String(b.dataSaida ?? ''), horaSaida, vendedor: codigo(b.vendedor), natureza: codigo(b.natureza), centro, subcentro,
    condicao: codigo(b.condicao), forma, banco: codigo(b.banco), numeroOrigem: linhaDeTexto(b.numeroOrigem, 60), consumidorFinal: linhaDeTexto(b.consumidorFinal, 200),
    observacoes: textoLivre(b.observacoes, 4000), observacoesAdicionais: textoLivre(b.observacoesAdicionais, 4000), tipoEntrega: b.tipoEntrega === '1' ? '1' : '0', modalidadeFrete,
    transportador: codigo(b.transportador), placa: linhaDeTexto(b.placa, 10).toUpperCase(), ufPlaca, volumesNumeracao: linhaDeTexto(b.volumesNumeracao, 60), volumesEspecie: linhaDeTexto(b.volumesEspecie, 60),
    ...valores,
  };
}

/** O que sai do pedido e só pode sair se nada depender dele: itens inteiros e fases de um item. */
export type Saidas = { itens: number[]; fases: Array<{ item: number; chave: string }> };

function conferirItens(b: AnyRecord, c: CatalogosPedido, antes: Pedido | null): { itens: ItemPedido[]; saidas: Saidas } | string {
  const brutos = lista(b.itens);
  if (!brutos.length) return 'O pedido precisa de pelo menos um produto.';
  if (brutos.length > MAXIMO_ITENS) return `O pedido pode ter até ${MAXIMO_ITENS} itens.`;
  const deAntes = new Map((antes?.itens ?? []).map((i) => [i.item, i]));
  let proximo = Math.max(0, ...deAntes.keys());
  const itens: ItemPedido[] = [];
  const saidas: Saidas = { itens: [], fases: [] };
  for (const [k, i] of brutos.entries()) {
    const velho = i.item === undefined || i.item === null ? undefined : deAntes.get(i.item as number);
    const r = `Item ${velho?.item ?? k + 1}`;
    if (i.item !== undefined && i.item !== null && !velho) return `${r}: não é deste pedido. Abra o pedido de novo.`;
    if (velho && itens.some((x) => x.item === velho.item)) return `${r}: repetido.`;
    const produto = codigo(i.produto);
    if (!produto) return `${r}: escolha o produto.`;
    if (velho && velho.produto !== produto) return `${r}: o produto de um item gravado não muda. Tire o item e inclua outro.`;
    const [quantidade, valorUnitario, desconto] = [r4(quantia(i.quantidade)), r6(quantia(i.valorUnitario)), r2(quantia(i.desconto))];
    if (!(quantidade > 0)) return `${r}: informe a quantidade.`;
    if (Number.isNaN(valorUnitario)) return `${r}: valor unitário inválido.`;
    if (Number.isNaN(desconto)) return `${r}: desconto inválido.`;
    if (desconto > dinheiro(quantidade * valorUnitario)) return `${r}: desconto maior que o valor do item.`;
    // Só ao diminuir: no Elevor há itens faturados acima do pedido, que continuam podendo ser alterados.
    const diminuiu = velho && quantidade + 1e-6 < velho.quantidade;
    if (diminuiu && quantidade + 1e-6 < velho.entregue) return `${r}: a quantidade não pode ficar abaixo do já entregue (${fmt(velho.entregue)}).`;
    if (diminuiu && quantidade + 1e-6 < velho.faturado) return `${r}: a quantidade não pode ficar abaixo do já faturado (${fmt(velho.faturado)}).`;
    if (i.dataEntrega && !dataValida(String(i.dataEntrega))) return `${r}: data de entrega inválida.`;

    // As fases: o entregue de cada uma continua com a mesma chave (pavimento, fase e subfase), na ordem.
    const fasesDeAntes = [...(velho?.fases ?? [])];
    const fases: FasePedido[] = [];
    for (const [j, f] of lista(i.fases).entries()) {
      const nova = { pavimento: codigo(f.pavimento), fase: codigo(f.fase), subfase: codigo(f.subfase), quantidade: r4(quantia(f.quantidade)) };
      const onde = fasesDeAntes.findIndex((x) => chaveFase(x) === chaveFase(nova));
      const velha = onde >= 0 ? fasesDeAntes.splice(onde, 1)[0] : undefined;
      if (!nova.pavimento && !nova.fase && !nova.subfase) return `${r}, fase ${j + 1}: escolha o pavimento, a fase ou a subfase.`;
      if (!velha && [nova.pavimento, nova.fase, nova.subfase].some((x) => x && !c.fases.has(x))) return `${r}, fase ${j + 1}: código desconhecido.`;
      if (!(nova.quantidade > 0)) return `${r}, fase ${j + 1}: informe a quantidade.`;
      if (velha && nova.quantidade + 1e-6 < velha.quantidade && nova.quantidade + 1e-6 < velha.entregue) return `${r}, fase ${j + 1}: a quantidade não pode ficar abaixo do já entregue.`;
      fases.push({ ...nova, entregue: velha?.entregue ?? 0 });
    }
    const soma = r4(fases.reduce((s, f) => s + f.quantidade, 0));
    if (soma > quantidade + 1e-6) return `${r}: as fases somam ${fmt(soma)}, mais que a quantidade do item.`;
    for (const f of fasesDeAntes) {
      if (f.entregue > 0) return `${r}: uma fase com entrega não pode sair do pedido.`;
      if (!fases.some((x) => chaveFase(x) === chaveFase(f))) saidas.fases.push({ item: velho!.item, chave: chaveFase(f) });
    }
    // Sem mudança no preço, o total fica como veio: o Elevor arredondava alguns de outro jeito.
    const mesmoPreco = velho && igual(velho.quantidade, quantidade) && igual(velho.valorUnitario, valorUnitario) && igual(velho.desconto ?? 0, desconto);
    itens.push(semVazios({
      ...(velho ?? {}), item: velho?.item ?? ++proximo, produto, quantidade, valorUnitario, desconto: semZero(desconto),
      valorTotal: mesmoPreco ? velho.valorTotal : dinheiro(quantidade * valorUnitario - desconto), entregue: velho?.entregue ?? 0, faturado: velho?.faturado ?? 0,
      dataEntrega: String(i.dataEntrega ?? ''), observacao: textoLivre(i.observacao, 2000), formulacao: codigo(i.formulacao), fases: fases.length ? fases : undefined,
    } as ItemPedido));
  }
  for (const i of deAntes.values()) {
    if (itens.some((x) => x.item === i.item)) continue;
    if (i.entregue > 0 || i.faturado > 0) return `O item ${i.item} não pode sair do pedido: já teve ${i.entregue > 0 ? 'entrega' : 'nota'}.`;
    saidas.itens.push(i.item);
  }
  return { itens, saidas };
}

function conferirPagamentos(b: AnyRecord, c: CatalogosPedido, antes: Pedido | null): Pagamento[] | string {
  const deAntes = antes?.pagamentos ?? [];
  const usadas = new Set<number>();
  const pagamentos: Pagamento[] = [];
  for (const [k, g] of lista(b.pagamentos).entries()) {
    const r = `Forma de pagamento, linha ${k + 1}`;
    const velho = typeof g.linha === 'number' ? deAntes[g.linha] : undefined;
    if (g.linha !== undefined && g.linha !== null && (!velho || usadas.has(g.linha as number))) return `${r}: não é deste pedido. Abra o pedido de novo.`;
    if (velho) usadas.add(g.linha as number);
    const novo = { forma: codigo(g.forma), valor: r2(quantia(g.valor)), vencimento: String(g.vencimento ?? ''), banco: codigo(g.banco), condicao: codigo(g.condicao), observacao: linhaDeTexto(g.observacao, 500) };
    if (velho && (velho.titulo || velho.adiantamento) && (velho.forma !== novo.forma || !igual(velho.valor, novo.valor))) return `${r}: está ligada a um título; a forma e o valor não mudam.`;
    if (!FORMAS.includes(novo.forma) && velho?.forma !== novo.forma) return `${r}: escolha a forma.`;
    if (!(novo.valor > 0) && !velho) return `${r}: informe o valor.`;
    if (Number.isNaN(novo.valor)) return `${r}: valor inválido.`;
    if (novo.vencimento && !dataValida(novo.vencimento)) return `${r}: vencimento inválido.`;
    if (novo.banco && !c.contas.has(novo.banco) && velho?.banco !== novo.banco) return `${r}: banco desconhecido.`;
    if (novo.condicao && !c.condicoes.has(novo.condicao) && velho?.condicao !== novo.condicao) return `${r}: condição desconhecida.`;
    pagamentos.push(semVazios({ ...(velho ?? {}), ...novo } as Pagamento));
  }
  if (deAntes.some((g, k) => (g.titulo || g.adiantamento) && !usadas.has(k))) return 'Uma forma de pagamento ligada a um título não pode sair do pedido.';
  return pagamentos;
}

/** O pedido conferido, pronto para gravar (sem o código, quando é novo), e o que sai dele. */
export function montarPedido(bruto: unknown, c: CatalogosPedido, antes: Pedido | null, hoje: string): { pedido: Pedido; saidas: Saidas } | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Pedido inválido.';
  const b = bruto as AnyRecord;
  const cabecalho = conferirCabecalho(b, c, antes, hoje);
  if (typeof cabecalho === 'string') return cabecalho;
  const itens = conferirItens(b, c, antes);
  if (typeof itens === 'string') return itens;
  const pagamentos = conferirPagamentos(b, c, antes);
  if (typeof pagamentos === 'string') return pagamentos;
  const { acrescimo, desconto, frete, descontoPontualidade, volumesQuantidade, sequenciaEntrega, ...resto } = cabecalho as Cabecalho & Record<string, number>;
  const produtos = r2(itens.itens.reduce((s, i) => s + i.valorTotal, 0));
  if (desconto > produtos + 0.005) return 'O desconto é maior que o valor dos produtos.';
  const pedido = semVazios({
    ...(antes ?? {}), codigo: antes?.codigo ?? '', numero: antes?.numero ?? '', situacao: 'normal', ...resto,
    desconto: semZero(desconto), frete: semZero(frete), descontoPontualidade: semZero(descontoPontualidade), volumesQuantidade: semZero(volumesQuantidade), sequenciaEntrega: semZero(sequenciaEntrega),
    // O acréscimo não tem campo, como na importação: é o que falta para o valor.
    valor: r2(produtos - desconto + acrescimo + frete), itens: itens.itens, pagamentos,
  } as unknown as Pedido);
  return { pedido, saidas: itens.saidas };
}

/** O que segura um item ou uma fase no pedido: a OP que o atende ou a carga que o leva. */
export function problemaDasSaidas(pedido: string, s: Saidas, ops: OpDoPedido[], cargas: CargaDoPedido[]): string {
  const naCarga = (item: number) => cargas.filter((x) => (x.itens ?? []).some((l) => l.pedido === pedido && l.item === item));
  for (const item of s.itens) {
    const op = ops.find((o) => o.situacao !== 'cancelada' && o.pedidos.some((p) => p.pedido === pedido && p.item === item));
    if (op) return `O item ${item} não pode sair do pedido: tem a OP ${op.codigo}.`;
    const carga = naCarga(item)[0];
    if (carga) return `O item ${item} não pode sair do pedido: está na expedição ${carga.codigo}.`;
  }
  for (const f of s.fases) {
    const carga = naCarga(f.item).find((x) => x.itens!.some((l) => l.pedido === pedido && l.item === f.item && chaveFase(l) === f.chave));
    if (carga) return `Item ${f.item}: a fase não pode sair do pedido, está na expedição ${carga.codigo}.`;
  }
  return '';
}

/** A entrada do pedido no índice compacto (a limpeza monta a mesma, em limpezaComercial.ts). */
export const entradaPedido = (p: Pedido, nomeCliente: string) => ({
  codigo: p.codigo, numero: p.numero, tipo: p.tipo, empresa: p.empresa ?? '', status: p.status, situacao: p.situacao, data: p.data, dataEntrega: p.dataEntrega ?? '', cliente: p.cliente ?? '', nomeCliente,
  vendedor: p.vendedor ?? '', centro: p.centro ?? '', subcentro: p.subcentro ?? '', valor: p.valor, pendente: r4(p.itens.reduce((s, i) => s + Math.max(0, i.quantidade - (i.entregue ?? 0)), 0)),
  produtos: [...new Set(p.itens.map((i) => i.produto))],
});

/** O que mudou, para o histórico: os campos simples com o antes e o depois, e os itens e pagamentos pela quantidade. */
function mudancasDoPedido(antes: Pedido, depois: Pedido): AnyRecord {
  const mudancas: AnyRecord = {};
  for (const k of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
    const [a, d] = [antes[k], depois[k]];
    if (JSON.stringify(a) === JSON.stringify(d) || ['interacoes', 'atualizadoEm', 'atualizadoPor'].includes(k)) continue;
    mudancas[k] = Array.isArray(a) || Array.isArray(d) ? { antes: lista(a).length, depois: lista(d).length } : { ...(a === undefined ? {} : { antes: a }), ...(d === undefined ? {} : { depois: d }) };
  }
  return mudancas;
}

export interface TransacaoPedidos {
  lerPedido(codigo: string): Promise<Pedido | null>;
  lerIndice(): Promise<AnyRecord[]>;
  lerContador(): Promise<number | null>;
  lerPessoa(codigo: string): Promise<AnyRecord | null>;
  /** Os códigos que não existem em erp-produtos. */
  produtosQueFaltam(codigos: string[]): Promise<string[]>;
  opsDoPedido(codigo: string): Promise<OpDoPedido[]>;
  cargasDoPedido(codigo: string): Promise<CargaDoPedido[]>;
  temNota(codigo: string): Promise<boolean>;
  gravarPedido(p: Pedido, uid: string): void;
  apagarPedido(codigo: string): void;
  gravarIndice(itens: AnyRecord[]): void;
  gravarContador(proximo: number): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpPedidosStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<CatalogosPedido>;
  transacao<T>(fn: (t: TransacaoPedidos) => Promise<T>): Promise<T>;
}

/** Agora em Brasília, como o Elevor guarda: "AAAA-MM-DDThh:mm:ss". */
const agoraBrasilia = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 19);

export function createErpPedidosService(store: ErpPedidosStore, agora = agoraBrasilia) {
  const entrar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const funcionario = await store.getEmployee(uid);
    if (!editaArea(funcionario, 'erp-comercial')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return { quem: uid, nome: linhaDeTexto(funcionario?.nome, 120) };
  };
  type Quem = Awaited<ReturnType<typeof entrar>>;
  const codigoDe = (data: unknown) => {
    const c = codigo((data as AnyRecord | null)?.codigo);
    if (!c) throw new HttpsError('invalid-argument', 'Pedido inválido.');
    return c;
  };
  const lerExistente = async (t: TransacaoPedidos, cod: string) => {
    const p = await t.lerPedido(cod);
    if (!p) throw new HttpsError('not-found', `Não existe o pedido ${cod}.`);
    return { ...p, itens: p.itens ?? [], pagamentos: p.pagamentos ?? [] };
  };
  const recusar = (mensagem: string) => { if (mensagem) throw new HttpsError('failed-precondition', mensagem); };
  const interacao = ({ quem, nome }: Quem, status: string, texto: string) => ({ quando: agora(), autor: quem, ...(nome ? { nomeAutor: nome } : {}), status, texto });
  const noIndice = (itens: AnyRecord[], entrada: AnyRecord) => [entrada, ...itens.filter((i) => String(i.codigo) !== entrada.codigo)].sort((a, b) => Number(b.codigo) - Number(a.codigo));
  const nomeNoIndice = (itens: AnyRecord[], cod: string) => String(itens.find((i) => String(i.codigo) === cod)?.nomeCliente ?? '');

  /** Grava o pedido novo ou os dados de um que existe (o status de um que existe muda em mudarStatus). */
  const gravar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const catalogos = await store.catalogos();
    const existente = codigo((data as AnyRecord | null)?.codigo);
    return store.transacao(async (t) => {
      const antes = existente ? await lerExistente(t, existente) : null;
      if (antes?.situacao === 'cancelado') recusar('O pedido está cancelado: reative antes de alterar.');
      const montado = montarPedido(data, catalogos, antes, agora().slice(0, 10));
      if (typeof montado === 'string') throw new HttpsError('invalid-argument', montado);
      const { pedido, saidas } = montado;
      const cliente = await t.lerPessoa(pedido.cliente);
      if (!cliente) recusar(`Não existe a pessoa ${pedido.cliente}.`);
      if (pedido.transportador && pedido.transportador !== antes?.transportador && !(await t.lerPessoa(pedido.transportador))) recusar(`Não existe o transportador ${pedido.transportador}.`);
      const conhecidos = new Set(antes?.itens.map((i) => i.produto));
      const faltam = await t.produtosQueFaltam([...new Set(pedido.itens.map((i) => i.produto).filter((p) => !conhecidos.has(p)))]);
      if (faltam.length) recusar(`Não existe o produto ${faltam[0]}.`);
      if (antes && (saidas.itens.length || saidas.fases.length)) recusar(problemaDasSaidas(antes.codigo, saidas, await t.opsDoPedido(antes.codigo), await t.cargasDoPedido(antes.codigo)));
      const indice = await t.lerIndice();
      if (!antes) {
        const proximo = Math.max((await t.lerContador()) ?? 1, ...indice.map((i) => Number(i.codigo) + 1));
        pedido.codigo = pedido.numero = String(proximo);
        pedido.interacoes = [interacao(quem, pedido.status, 'Incluiu o Pedido')];
        t.gravarContador(proximo + 1);
      }
      t.gravarPedido(pedido, quem.quem);
      t.gravarIndice(noIndice(indice, entradaPedido(pedido, String(cliente?.nome ?? ''))));
      t.gravarHistorico({
        uid: quem.quem, colecao: 'erp-pedidos', codigo: pedido.codigo, acao: antes ? 'alteracao' : 'inclusao',
        mudancas: antes ? mudancasDoPedido(antes, pedido) : { valor: { depois: pedido.valor }, itens: { depois: pedido.itens.length } },
      });
      return { codigo: pedido.codigo };
    });
  };

  /** Muda o status e guarda a interação, com o texto que a pessoa escrever. */
  const mudarStatus = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    const { status: catalogo } = await store.catalogos();
    const novo = String((data as AnyRecord).status ?? '');
    const s = catalogo.get(novo);
    if (!s) throw new HttpsError('invalid-argument', 'Status desconhecido.');
    const texto = textoLivre((data as AnyRecord).texto, 2000);
    return store.transacao(async (t) => {
      const p = await lerExistente(t, cod);
      if (p.situacao === 'cancelado') recusar('O pedido está cancelado: reative antes de mudar o status.');
      if (p.status === novo) recusar(`O pedido já está em ${String(s.descricao ?? novo)}.`);
      // Escolha H: as listas vazias (todas as do Elevor) querem dizer qualquer status.
      const [saida, entrada] = [lista(catalogo.get(p.status)?.posteriores).map(String), lista(s.anteriores).map(String)];
      if ((saida.length && !saida.includes(novo)) || (entrada.length && !entrada.includes(p.status))) recusar(`Do status atual não se passa para ${String(s.descricao ?? novo)}.`);
      const indice = await t.lerIndice();
      const pedido: Pedido = { ...p, status: novo, interacoes: [...lista(p.interacoes), interacao(quem, novo, texto || `Alterou o status para ${String(s.descricao ?? novo)}`)] };
      t.gravarPedido(pedido, quem.quem);
      t.gravarIndice(noIndice(indice, entradaPedido(pedido, nomeNoIndice(indice, cod))));
      t.gravarHistorico({ uid: quem.quem, colecao: 'erp-pedidos', codigo: cod, acao: 'alteracao', mudancas: { status: { antes: p.status, depois: novo } } });
      return { codigo: cod };
    });
  };

  /** Cancela o pedido, com o motivo, ou reativa o cancelado. */
  const mudarSituacao = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    const reativar = (data as AnyRecord).reativar === true;
    const motivo = textoLivre((data as AnyRecord).motivo, 500);
    if (!reativar && !motivo) throw new HttpsError('invalid-argument', 'Informe o motivo do cancelamento.');
    return store.transacao(async (t) => {
      const p = await lerExistente(t, cod);
      if (reativar !== (p.situacao === 'cancelado')) recusar(reativar ? 'O pedido não está cancelado.' : 'O pedido já está cancelado.');
      if (!reativar) {
        if (p.itens.some((i) => i.entregue > 0 || i.faturado > 0)) recusar('O pedido já teve entrega ou nota: não dá para cancelar.');
        const abertas = (await t.opsDoPedido(cod)).filter((o) => o.situacao !== 'cancelada' && !o.estoqueAtualizado);
        if (abertas.length) recusar(`O pedido tem OP em aberto (${abertas.map((o) => o.codigo).join(', ')}). Cancele as OPs antes.`);
        const cargas = (await t.cargasDoPedido(cod)).filter((x) => x.status === 'aberta');
        if (cargas.length) recusar(`O pedido está na expedição ${cargas[0].codigo}, em aberto. Tire-o da carga antes.`);
      }
      const indice = await t.lerIndice();
      const pedido: Pedido = {
        ...p, situacao: reativar ? 'normal' : 'cancelado', motivoCancelamento: motivo,
        interacoes: [...lista(p.interacoes), interacao(quem, p.status, reativar ? 'Reativou o Pedido' : `Cancelou o Pedido: ${motivo}`)],
      };
      if (reativar) delete pedido.motivoCancelamento;
      t.gravarPedido(pedido, quem.quem);
      t.gravarIndice(noIndice(indice, entradaPedido(pedido, nomeNoIndice(indice, cod))));
      t.gravarHistorico({
        uid: quem.quem, colecao: 'erp-pedidos', codigo: cod, acao: reativar ? 'reativacao' : 'cancelamento', mudancas: { situacao: { antes: p.situacao, depois: pedido.situacao } }, ...(reativar ? {} : { motivo }),
      });
      return { codigo: cod };
    });
  };

  /** Exclui o pedido criado no ERP em que nada se apoia. */
  const excluir = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    return store.transacao(async (t) => {
      const p = await lerExistente(t, cod);
      if (p.importadoEm) recusar('O pedido veio do Elevor: cancele em vez de excluir.');
      const [ops, cargas, nota] = [await t.opsDoPedido(cod), await t.cargasDoPedido(cod), await t.temNota(cod)];
      if (ops.length || cargas.length || nota || p.itens.some((i) => i.entregue > 0 || i.faturado > 0)) recusar('O pedido tem OP, expedição ou nota: cancele em vez de excluir.');
      const indice = await t.lerIndice();
      t.apagarPedido(cod);
      t.gravarIndice(indice.filter((i) => String(i.codigo) !== cod));
      t.gravarHistorico({ uid: quem.quem, colecao: 'erp-pedidos', codigo: cod, acao: 'exclusao', mudancas: {}, antes: p });
      return { codigo: cod };
    });
  };

  return { gravar, mudarStatus, mudarSituacao, excluir };
}

const service = createErpPedidosService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const nomes = ['empresas', 'status-pedido', 'vendedores', 'naturezas-operacao', 'centros-custo', 'subcentros-custo', 'condicoes-pagamento', 'contas-bancarias', 'fases-obra'];
    const [empresas, status, vendedores, naturezas, centros, subcentros, condicoes, contas, fases] = (await db.getAll(...nomes.map((n) => db.collection('erp-catalogos').doc(n))))
      .map((s) => new Map(lista(s.get('itens')).map((i) => [String(i.codigo), i as Item])));
    return { empresas, status, vendedores, naturezas, centros, subcentros, condicoes, contas, fases };
  },
  transacao: (fn) => db.runTransaction(async (tx) => {
    const agora = () => FieldValue.serverTimestamp();
    const pedidos = db.collection('erp-pedidos');
    const contador = db.collection('erp-contadores').doc('pedidos');
    const indice = db.collection('erp-indices').doc('pedidos');
    const ler = async (colecao: string, c: string) => { const s = await tx.get(db.collection(colecao).doc(c)); return s.exists ? (s.data() as AnyRecord) : null; };
    return fn({
      lerPedido: (c) => ler('erp-pedidos', c) as Promise<Pedido | null>,
      lerIndice: async () => lista((await tx.get(indice)).get('itens')),
      async lerContador() {
        const n = Number((await tx.get(contador)).get('proximo'));
        return Number.isSafeInteger(n) && n > 0 ? n : null;
      },
      lerPessoa: (c) => ler('erp-pessoas', c),
      async produtosQueFaltam(codigos) {
        if (!codigos.length) return [];
        const docs = await tx.getAll(...codigos.map((c) => db.collection('erp-produtos').doc(c)), { fieldMask: ['codigo'] });
        return docs.filter((d) => !d.exists).map((d) => d.id);
      },
      // O índice das OPs diz quais são; o item atendido só está no documento.
      async opsDoPedido(c) {
        const codigos = lista((await tx.get(db.collection('erp-indices').doc('producoes'))).get('itens')).filter((o) => lista(o.pedidos).map(String).includes(c)).map((o) => String(o.codigo));
        if (!codigos.length) return [];
        return (await tx.getAll(...codigos.map((o) => db.collection('erp-producoes').doc(o)))).filter((d) => d.exists).map((d) => d.data() as OpDoPedido);
      },
      cargasDoPedido: async (c) => (await tx.get(db.collection('erp-expedicoes').where('pedidos', 'array-contains', c))).docs.map((d) => d.data() as CargaDoPedido),
      temNota: async (c) => !(await tx.get(db.collection('erp-notas').where('pedidos', 'array-contains', c).limit(1))).empty,
      gravarPedido(p, uid) { tx.set(pedidos.doc(p.codigo), { ...p, atualizadoPor: uid, atualizadoEm: agora() }); },
      apagarPedido(c) { tx.delete(pedidos.doc(c)); },
      gravarIndice(itens) { tx.set(indice, { itens }, { merge: true }); },
      gravarContador(proximo) { tx.set(contador, { proximo }, { merge: true }); },
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
    });
  }),
});

const opcoes = { region: 'southamerica-east1' };
export const erpPedidoGravar = onCall(opcoes, (request) => service.gravar(request.auth?.uid, request.data));
export const erpPedidoStatus = onCall(opcoes, (request) => service.mudarStatus(request.auth?.uid, request.data));
export const erpPedidoSituacao = onCall(opcoes, (request) => service.mudarSituacao(request.auth?.uid, request.data));
export const erpPedidoExcluir = onCall(opcoes, (request) => service.excluir(request.auth?.uid, request.data));

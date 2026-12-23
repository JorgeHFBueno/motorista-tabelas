import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import {
  hojeBrasilia, lerRegrasEstoque, movimentosDaOrigem, pedidoDeEstorno, prepararEstoque, r4, r6, semEstorno, transacaoEstoque,
  type MovimentoKardex, type PedidoEstoque, type RegrasEstoque, type TransacaoEstoque,
} from './erpEstoqueMotor.js';
import type { Expedicao } from './erpExpedicoes.js';
import type { ItemPedido, Pedido } from './erpPedidos.js';
import { abertosAtualizados, dataValida, NUMERACAO_INICIAL, r2, repartir, type Titulo } from './erpTitulos.js';

// Notas do ERP (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#gravação-da-nota): gravar, cancelar e a entrega. Numa
// transação, a nota grava o documento, o estoque, os títulos, o faturado dos pedidos e a ligação com a carga. No começo, só adm2.
// - O ERP não fala com a SEFAZ: ele numera e emite a nota gerencial (série GER); a NF-e e a NFS-e entram já autorizadas, com o número delas.
// - A natureza de operação decide tudo, como no Elevor: o sentido, os estoques em que mexe, se refaz o custo médio e se gera título.
// - Título: um por forma de pagamento, todos em aberto, quando a natureza tem o tipo de documento. A baixa é na Baixa de Títulos.
// - Transferência automática: a compra de uma empresa com essa natureza cria a segunda nota, que dá a entrada na empresa do estoque.
// - Não há alteração: a nota errada se cancela (estoque, títulos, faturado e carga voltam) e se lança de novo.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

export type ItemNota = AnyRecord & {
  item: number; produto: string; quantidade: number; valorUnitario: number; valorTotal: number; cfop?: string; servico?: boolean; pedido?: { codigo: string; item: number };
  tipoEstoque?: string; terceiro?: string; estoques?: Array<{ tipoEstoque: string; terceiro?: string }>;
};
export type FormaNota = { forma: string; vencimento: string; valor: number; banco?: string; titulo?: string };
export type Nota = AnyRecord & {
  codigo: string; numero: string; serie: string; modelo: string; tipo: 'E' | 'S'; emissaoPropria: boolean; situacao: 'normal' | 'cancelada' | 'denegada'; emissao: string;
  entrada?: string; saida?: string; empresa: string; pessoa: string; natureza: string; valorTotal: number; chave?: string; itens: ItemNota[]; pedidos?: string[];
  formasPagamento: FormaNota[]; rateio: Array<{ centro: string; subcentro: string; valor: number }>; expedicao?: string; transferencia?: { origem?: string; destino?: string };
};
export type CatalogosNota = {
  empresas: Map<string, Item>; naturezas: Map<string, Item>; vendedores: Set<string>; planos: Map<string, Item>; centros: Map<string, Item>; contas: Set<string>; situacoes: Set<string>;
};

const MAXIMO_ITENS = 200;
const FORMAS: Record<string, string> = { 1: 'pagaDinheiro', 2: 'pagaCheque', 3: 'pagaCartao', 4: 'pagaBoleto', 5: 'pagaAPrazo' };
const MODELOS_PROPRIOS = ['55', 'NFS'];
const MODELOS_DE_TERCEIRO = ['55', '03', '01', 'NFS'];
const FRETES = ['0', '1', '2', '3', '4', '9'];
const ESTOQUES = [['estoqueProprio', '1'], ['estoqueRetirado', '3'], ['estoqueFabrica', '2']] as const;
const lista = (v: unknown) => (Array.isArray(v) ? (v as AnyRecord[]) : []);
const objeto = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as AnyRecord) : {});
const codigo = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? v.trim() : '');
const linhaDeTexto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const textoLivre = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const quantia = (v: unknown) => (v === undefined || v === null || v === '' ? 0 : typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e9 ? v : NaN);
const semVazios = <T extends AnyRecord>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== 0 && v !== false)) as T;
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const reais = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sim = (v: unknown) => ['1', 'true'].includes(String(v ?? ''));
const digitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/** A chave da NF-e: 44 dígitos com o verificador certo. */
export function chaveValida(chave: string): boolean {
  if (!/^\d{44}$/.test(chave)) return false;
  let soma = 0;
  for (let k = 42, peso = 2; k >= 0; k--, peso = peso === 9 ? 2 : peso + 1) soma += Number(chave[k]) * peso;
  const resto = soma % 11;
  return Number(chave[43]) === (resto < 2 ? 0 : 11 - resto);
}

/** Os valores do item que a tela manda prontos (do XML ou digitados); os que entram na conta do total e do custo vêm primeiro. */
const VALORES_DO_ITEM = ['valorDesconto', 'valorAcrescimo', 'valorFrete', 'valorSeguro', 'valorDespesas', 'valorIpi', 'valorIcmsSt'] as const;
const IMPOSTOS_DO_ITEM = [
  'baseIcms', 'aliquotaIcms', 'valorIcms', 'baseIcmsSt', 'aliquotaIcmsSt', 'baseIpi', 'aliquotaIpi', 'basePis', 'aliquotaPis', 'valorPis', 'baseCofins', 'aliquotaCofins', 'valorCofins', 'valorFcpSt',
  'baseIssqn', 'aliquotaIssqn', 'valorIssqn',
] as const;
const SOMADOS_NA_NOTA = [...VALORES_DO_ITEM, 'valorIcms', 'valorPis', 'valorCofins', 'valorFcpSt', 'valorIssqn'] as const;
const RETENCOES = ['irrf', 'inss', 'csll', 'pis', 'cofins', 'issqn'] as const;
const soma = (itens: AnyRecord[], campo: string) => r2(itens.reduce((s, i) => s + ((i[campo] as number | undefined) ?? 0), 0));

/** O custo unitário da entrada, como o Elevor compôs em 1.011 de 1.019 entradas: o valor − desconto + IPI + ST + frete, seguro e despesas. */
export const custoDaEntrada = (i: ItemNota) => {
  const v = (k: string) => (i[k] as number | undefined) ?? 0;
  return r6((i.valorTotal - v('valorDesconto') + v('valorAcrescimo') + v('valorIpi') + v('valorIcmsSt') + v('valorFcpSt') + v('valorFrete') + v('valorSeguro') + v('valorDespesas')) / i.quantidade);
};

/** Os estoques em que a natureza mexe, a saída antes da entrada (a retirada sai do Próprio e entra no Retirado do cliente). */
type Perna = { tipo: string; sentido: 'E' | 'S' };
export const estoquesDaNatureza = (n: Item): Perna[] => ESTOQUES.filter(([campo]) => ['+', '-'].includes(n[campo])).map(([campo, tipo]): Perna => ({ tipo, sentido: n[campo] === '+' ? 'E' : 'S' }))
  .sort((a, b) => b.sentido.localeCompare(a.sentido));

/** `nota` sai sem o código (e a gerencial sem o número), que a transação dá. */
type Entrada = { nota: Nota; expedicao: string };

/** A nota conferida contra os catálogos (sem pessoa, produtos, pedidos e numeração, que a transação lê); um texto diz o problema. */
export function conferirNota(bruto: unknown, c: CatalogosNota, hoje: string): Entrada | string {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'Nota inválida.';
  const b = bruto as AnyRecord;
  const emissaoPropria = b.emissaoPropria === true;
  const [empresa, natureza] = [codigo(b.empresa), codigo(b.natureza)];
  if (!c.empresas.has(empresa)) return 'Escolha a empresa.';
  const pessoa = codigo(b.pessoa);
  if (!pessoa) return `Escolha o ${emissaoPropria ? 'cliente ou fornecedor' : 'fornecedor'}.`;
  const nat = c.naturezas.get(natureza);
  if (!nat) return 'Escolha a natureza de operação.';
  if (sim(nat.inativo)) return 'A natureza de operação está inativa.';
  const tipo = nat.tipo === 'E' ? 'E' : 'S';
  if (!emissaoPropria && tipo !== 'E') return 'A nota do fornecedor precisa de uma natureza de entrada.';
  if (nat.naturezaTransferencia && (tipo !== 'E' || !c.empresas.has(nat.empresaTransferencia ?? '') || !c.naturezas.has(nat.naturezaTransferencia))) {
    return 'Esta natureza transfere o estoque entre empresas: ela não diz a empresa de destino. Lance o Acerto de Estoque nas duas empresas.';
  }

  // Datas: a emissão é do documento; o movimento (entrada ou saída) é o dia do estoque.
  const emissao = String(b.emissao ?? '');
  const movimento = String(b.movimento || emissao);
  if (!dataValida(emissao)) return 'Data de emissão inválida.';
  if (!dataValida(movimento)) return `Data de ${emissaoPropria ? 'saída' : 'entrada'} inválida.`;
  if (emissao > hoje || movimento > hoje) return 'A data da nota não pode ser depois de hoje.';
  if (movimento < emissao) return `A data de ${emissaoPropria ? 'saída' : 'entrada'} não pode ser antes da emissão.`;
  const horaSaida = linhaDeTexto(b.horaSaida, 5);
  if (horaSaida && !/^([01]\d|2[0-3]):[0-5]\d$/.test(horaSaida)) return 'Hora de saída inválida.';

  // O documento: a gerencial o ERP numera; as outras vêm com o número que já têm.
  const gerencial = emissaoPropria && nat.serie === 'GER';
  const modelo = gerencial ? 'GER' : String(b.modelo ?? '');
  if (!gerencial && !(emissaoPropria ? MODELOS_PROPRIOS : MODELOS_DE_TERCEIRO).includes(modelo)) return 'Escolha o modelo da nota.';
  const numero = gerencial ? '' : digitos(b.numero).replace(/^0+/, '');
  if (!gerencial && (!numero || numero.length > 15)) return 'Informe o número da nota.';
  const serie = gerencial ? 'GER' : linhaDeTexto(b.serie, 5).toUpperCase();
  const chave = gerencial ? '' : digitos(b.chave);
  if (chave && !chaveValida(chave)) return 'A chave de acesso não confere: são 44 números, com o dígito verificador.';
  if (chave && (String(Number(chave.slice(25, 34))) !== numero || chave.slice(20, 22) !== modelo)) return 'A chave de acesso é de outra nota (o número ou o modelo não bate).';
  if (chave && emissaoPropria && chave.slice(6, 20) !== digitos(c.empresas.get(empresa)!.cnpj)) return 'A chave de acesso não é desta empresa.';
  if (emissaoPropria && modelo === '55' && !chave) return 'Informe a chave de acesso: o ERP registra a NF-e já autorizada pelo emissor.';

  const vendedor = codigo(b.vendedor);
  if (vendedor && !c.vendedores.has(vendedor)) return 'Vendedor desconhecido.';
  const banco = codigo(b.banco);
  if (banco && !c.contas.has(banco)) return 'Banco desconhecido.';

  const brutos = lista(b.itens);
  if (!brutos.length) return 'A nota precisa de pelo menos um item.';
  if (brutos.length > MAXIMO_ITENS) return `A nota pode ter até ${MAXIMO_ITENS} itens.`;
  const estoques = estoquesDaNatureza(nat).map((e) => ({ tipoEstoque: e.tipo, ...(e.tipo === '1' ? {} : { terceiro: pessoa }) }));
  const itens: ItemNota[] = [];
  for (const [k, i] of brutos.entries()) {
    const r = `Item ${k + 1}`;
    const produto = codigo(i.produto);
    if (!produto) return `${r}: escolha o produto.`;
    const [quantidade, valorUnitario] = [quantia(i.quantidade), quantia(i.valorUnitario)];
    if (!(r4(quantidade) > 0)) return `${r}: informe a quantidade.`;
    if (Number.isNaN(valorUnitario)) return `${r}: valor unitário inválido.`;
    const valores: AnyRecord = {};
    for (const campo of [...VALORES_DO_ITEM, ...IMPOSTOS_DO_ITEM]) {
      const v = quantia(i[campo]);
      if (Number.isNaN(v)) return `${r}: valor inválido (${campo}).`;
      valores[campo] = campo.startsWith('aliquota') ? r4(v) : r2(v);
    }
    // O total do documento vale quando vem do XML (o unitário tem até 10 casas); senão, é a conta.
    const calculado = r2(r6(quantidade * valorUnitario));
    const valorTotal = i.valorTotal === undefined ? calculado : r2(quantia(i.valorTotal));
    if (!(Math.abs(valorTotal - calculado) <= Math.max(0.05, calculado * 0.001))) return `${r}: o total (${reais(valorTotal)}) não é a quantidade vezes o unitário (${reais(calculado)}).`;
    if ((valores.valorDesconto as number) > valorTotal + 0.005) return `${r}: o desconto passa do valor do item.`;
    const cfop = linhaDeTexto(i.cfop, 5);
    if (cfop && !/^[1-7]\.\d{3}$/.test(cfop)) return `${r}: CFOP inválido.`;
    const pedido = objeto(i.pedido);
    const ligado = pedido.codigo ? { codigo: codigo(pedido.codigo), item: Number(pedido.item) } : undefined;
    if (ligado && (!ligado.codigo || !Number.isInteger(ligado.item) || ligado.item <= 0)) return `${r}: item do pedido inválido.`;
    if (ligado && (tipo !== 'S' || !emissaoPropria)) return `${r}: só a nota de saída se liga a um pedido.`;
    const servico = i.servico === true;
    const doXml = objeto(i.xml);
    const xml = semVazios(Object.fromEntries(['codigo', 'descricao', 'cfop', 'unidade', 'cst'].map((x) => [x, linhaDeTexto(doXml[x], 120)])
      .concat(['quantidade', 'valorUnitario', 'valorTotal'].map((x) => [x, quantia(doXml[x]) || 0] as never))));
    itens.push(semVazios({
      item: k + 1, produto, quantidade: r4(quantidade), valorUnitario: r6(valorUnitario), valorTotal, cfop, servico, ...valores, cstCompleto: linhaDeTexto(i.cstCompleto, 4), cstIpi: linhaDeTexto(i.cstIpi, 3),
      cstPis: linhaDeTexto(i.cstPis, 3), cstCofins: linhaDeTexto(i.cstCofins, 3), descricao: linhaDeTexto(i.descricao, 200), observacao: textoLivre(i.observacao, 500), pedido: ligado,
      xml: Object.keys(xml).length ? xml : undefined,
      ...(servico || !estoques.length || nat.naturezaTransferencia ? {} : estoques.length === 1 ? estoques[0] : { estoques }),
    }) as ItemNota);
  }

  const brutasRet = objeto(b.retencoes);
  const retencoes = semVazios(Object.fromEntries(RETENCOES.map((k) => [k, r2(quantia(brutasRet[k]))])));
  if (Object.values(retencoes).some((v) => Number.isNaN(v))) return 'Valor de retenção inválido.';
  const retido = r2(Object.values(retencoes).reduce((s: number, v) => s + (v as number), 0));
  // O total: a soma dos itens; o do XML pode ter diferença que o item não mostra (ICMS desonerado). Na NFS-e própria, já sem as retenções,
  // como no Elevor; na do fornecedor, o total é o do documento e as retenções saem das parcelas.
  const liquida = emissaoPropria && modelo === 'NFS';
  const calculado = r2(r6(itens.reduce((s, i) => s + i.valorTotal, 0) - soma(itens, 'valorDesconto') + soma(itens, 'valorAcrescimo') + soma(itens, 'valorFrete') + soma(itens, 'valorSeguro')
    + soma(itens, 'valorDespesas') + soma(itens, 'valorIpi') + soma(itens, 'valorIcmsSt') + soma(itens, 'valorFcpSt') - (liquida ? retido : 0)));
  const valorTotal = b.valorTotal === undefined ? calculado : r2(quantia(b.valorTotal));
  if (Number.isNaN(valorTotal) || (!chave && Math.abs(valorTotal - calculado) > 0.005)) return `O total da nota não é a soma dos itens${liquida && retido ? ' sem as retenções' : ''} (${reais(calculado)}).`;
  if (valorTotal < 0 || (!liquida && retido > valorTotal)) return 'As retenções passam do total da nota.';
  const aPagar = liquida ? valorTotal : r2(valorTotal - retido);

  // As formas de pagamento: a soma é o total, ou o total menos as retenções.
  const formas: FormaNota[] = [];
  const permitidas = Object.keys(FORMAS).filter((f) => sim(nat[FORMAS[f]]));
  for (const [k, f] of lista(b.formasPagamento).entries()) {
    const r = `Forma de pagamento ${k + 1}`;
    const forma = String(f.forma ?? '');
    if (!FORMAS[forma]) return `${r}: escolha Dinheiro, Cheque, Cartão, Boleto ou A Prazo.`;
    if (permitidas.length && !permitidas.includes(forma)) return `${r}: a natureza de operação não permite esta forma.`;
    const [valor, vencimento, conta] = [r2(quantia(f.valor)), String(f.vencimento || emissao), codigo(f.banco)];
    if (!(valor > 0)) return `${r}: informe o valor.`;
    if (!dataValida(vencimento) || vencimento < emissao) return `${r}: vencimento inválido ou antes da emissão.`;
    if (conta && !c.contas.has(conta)) return `${r}: banco desconhecido.`;
    formas.push(semVazios({ forma, vencimento, valor, banco: conta }) as FormaNota);
  }
  if (formas.length > 60) return 'Até 60 formas de pagamento.';
  const pago = r2(formas.reduce((s, f) => s + f.valor, 0));
  if (formas.length && Math.abs(pago - valorTotal) > 0.005 && Math.abs(pago - aPagar) > 0.005) {
    return `As formas de pagamento somam ${reais(pago)}, e a nota é de ${reais(aPagar)}${retido ? ' sem as retenções' : ''}.`;
  }

  // O plano e o rateio por centro de custo (o parâmetro do Elevor obriga o centro em toda nota).
  const plano = codigo(b.plano) || codigo(nat.planoContas);
  const geraTitulo = formas.length > 0 && Boolean(documentoDaNatureza(nat, tipo));
  if (plano && c.planos.get(plano)?.analitica !== '1') return 'O plano de contas precisa ser uma conta analítica.';
  if (geraTitulo && !plano) return 'Escolha o plano de contas dos títulos.';
  const rateio: Nota['rateio'] = [];
  for (const [k, l] of lista(b.rateio).entries()) {
    const r = `Centro de custo ${k + 1}`;
    const [centro, subcentro, valor] = [codigo(l.centro), codigo(l.subcentro), r2(quantia(l.valor))];
    const doCentro = c.centros.get(centro);
    if (!doCentro) return `${r}: escolha o centro de custo.`;
    if (subcentro && !(doCentro.subcentros ?? '').split(',').includes(subcentro)) return `${r}: o subcentro não é do centro ${doCentro.descricao}.`;
    if (!(valor > 0) && valorTotal > 0) return `${r}: informe o valor.`;
    if (rateio.some((x) => x.centro === centro && x.subcentro === subcentro)) return `${r}: está repetido.`;
    rateio.push({ centro, subcentro, valor });
  }
  if (!rateio.length) return 'Escolha o centro de custo.';
  if (rateio.length > 50) return 'Rateio: até 50 linhas.';
  if (Math.abs(r2(rateio.reduce((s, l) => s + l.valor, 0)) - valorTotal) > 0.005) return `Os centros de custo não somam o total da nota (${reais(valorTotal)}).`;

  const t = objeto(b.transporte);
  const modalidade = codigo(t.modalidade);
  if (modalidade && !FRETES.includes(modalidade)) return 'Tipo de frete inválido.';
  const v = objeto(t.volumes);
  const pesos = [quantia(t.pesoBruto), quantia(t.pesoLiquido), quantia(v.quantidade)];
  if (pesos.some(Number.isNaN)) return 'Peso ou volumes inválidos.';
  const volumes = semVazios({ quantidade: pesos[2], especie: linhaDeTexto(v.especie, 60), marca: linhaDeTexto(v.marca, 60), numeracao: linhaDeTexto(v.numeracao, 60) });
  const transporte = semVazios({
    modalidade, transportador: codigo(t.transportador), nome: linhaDeTexto(t.nome, 120), documento: digitos(t.documento).slice(0, 14), placa: linhaDeTexto(t.placa, 10).toUpperCase(),
    uf: linhaDeTexto(t.uf, 2).toUpperCase(), cidade: linhaDeTexto(t.cidade, 100), motorista: linhaDeTexto(t.motorista, 100), pesoBruto: pesos[0], pesoLiquido: pesos[1],
    volumes: Object.keys(volumes).length ? volumes : undefined,
  });
  const servicos = itens.filter((i) => i.servico);
  const nota = semVazios({
    numero, serie, modelo, especie: 'NF', tipo, situacao: 'normal', emissao, ...(emissaoPropria ? { saida: movimento } : { entrada: movimento }), horaSaida, empresa, pessoa, natureza,
    cfop: itens[0].cfop, plano, vendedor, banco, chave, protocolo: digitos(b.protocolo).slice(0, 20), autorizadaEm: linhaDeTexto(b.autorizadaEm, 19),
    valorProdutos: r2(itens.filter((i) => !i.servico).reduce((s, i) => s + i.valorTotal, 0)), valorServicos: r2(servicos.reduce((s, i) => s + i.valorTotal, 0)),
    ...Object.fromEntries(SOMADOS_NA_NOTA.map((k) => [k, soma(itens, k)])), retencoes: Object.keys(retencoes).length ? retencoes : undefined,
    transporte: Object.keys(transporte).length ? transporte : undefined, mensagem: textoLivre(b.mensagem, 4000), mensagemAdicional: textoLivre(b.mensagemAdicional, 4000), mensagemIcms: textoLivre(b.mensagemIcms, 4000),
  });
  const pedidos = [...new Set(itens.map((i) => i.pedido?.codigo).filter((x): x is string => Boolean(x)))];
  if (pedidos.length > 30) return 'A nota pode juntar até 30 pedidos.';
  const expedicao = codigo(b.expedicao);
  if (expedicao && !pedidos.length) return 'A nota da expedição precisa dos itens dos pedidos dela.';
  return {
    nota: { ...nota, codigo: '', numero, emissaoPropria, valorTotal, itens, formasPagamento: formas, rateio, ...(pedidos.length ? { pedidos } : {}), ...(expedicao ? { expedicao } : {}) } as Nota,
    expedicao,
  };
}

/** O tipo de documento dos títulos da natureza; sem ele, a nota não gera título (a remessa para a obra, por exemplo). */
const documentoDaNatureza = (n: Item, tipo: 'E' | 'S') => (tipo === 'E' ? n.tipoDocumentoPagar : n.tipoDocumentoReceber) || '';

/** Os movimentos de estoque da nota, na ordem dos itens. */
export function movimentosDaNota(n: Nota, nat: Item): PedidoEstoque[] {
  const pernas = estoquesDaNatureza(nat);
  const atualizaCusto = sim(nat.atualizaCusto);
  return n.itens.filter((i) => !i.servico).flatMap((i) => pernas.map(({ tipo, sentido }): PedidoEstoque => ({
    empresa: n.empresa, produto: i.produto, tipoEstoque: tipo, ...(tipo === '1' ? {} : { terceiro: n.pessoa }), data: n.saida ?? n.entrada ?? n.emissao, tipo: sentido, quantidade: i.quantidade,
    origem: { tipo: 'nota', codigo: n.codigo, numero: n.numero }, pessoa: n.pessoa,
    // A compra refaz a média; o que entra no Retirado leva o custo com que saiu do Próprio; o resto não muda a média.
    ...(sentido === 'S' ? {} : atualizaCusto ? { custo: custoDaEntrada(i) }
      : tipo !== '1' && pernas[0].sentido === 'S' ? { custo: (feitos: MovimentoKardex[]) => feitos.at(-1)?.custo } : {}),
  })));
}

/** O pedido com o faturado da nota somado (1) ou tirado (−1); um texto diz por que não dá. A remessa da entrega futura vem depois da venda. */
export function comFaturado(p: Pedido, n: Pick<Nota, 'itens'>, sinal: 1 | -1, semLimite = false): Pedido | string {
  const itens = p.itens.map((i): ItemPedido => ({ ...i }));
  for (const l of n.itens.filter((x) => x.pedido?.codigo === p.codigo)) {
    const i = itens.find((x) => x.item === l.pedido!.item);
    const r = `Pedido ${p.numero || p.codigo}, item ${l.pedido!.item}`;
    if (!i) { if (sinal < 0) continue; return `${r}: não existe no pedido.`; }
    if (sinal > 0 && i.produto !== l.produto) return `${r}: o produto da nota (${l.produto}) não é o do pedido (${i.produto}).`;
    const falta = r4(Math.max(0, i.quantidade - (i.faturado ?? 0)));
    if (sinal > 0 && !semLimite && l.quantidade > falta + 1e-6) return `${r}: a quantidade (${fmt(l.quantidade)}) passa do que falta faturar (${fmt(falta)}).`;
    i.faturado = Math.max(0, r4((i.faturado ?? 0) + sinal * l.quantidade));
  }
  return { ...p, itens };
}

/** Os títulos da nota: um por forma, com o rateio dela na mesma proporção. */
export function titulosDaNota(n: Nota, nat: Item, nomePessoa: string, codigos: string[], situacoes: Set<string>): Titulo[] {
  return n.formasPagamento.map((f, k) => {
    const partes = repartir(f.valor, n.rateio.map((l) => l.valor));
    return {
      codigo: codigos[k], tipo: n.tipo === 'E' ? 'P' : 'R', empresa: n.empresa, pessoa: n.pessoa, nomePessoa, numero: n.numero, sequencia: k + 1, parcelas: n.formasPagamento.length, grupo: codigos[0],
      tipoDocumento: documentoDaNatureza(nat, n.tipo), situacao: situacoes.has(nat.situacaoTitulos ?? '') ? nat.situacaoTitulos : '1', emissao: n.entrada ?? n.emissao,
      // A entrada lançada depois do vencimento mantém o vencimento da nota.
      vencimento: f.vencimento, programacao: f.vencimento, valor: f.valor, historico: '', linhaDigitavel: '', banco: f.banco ?? '', meio: '', condicao: '', descontoPontualidade: 0, multa: 0, juros: 0,
      competencia: '', referencia: { tipo: '', numero: '' }, rateio: n.rateio.map((l, i) => ({ plano: String(n.plano), centro: l.centro, subcentro: l.subcentro, valor: partes[i] })).filter((l) => l.valor > 0),
      baixas: [], saldo: f.valor, situacaoFinanceira: 'aberto', cancelamento: null, nota: n.codigo, ...(n.vendedor ? { vendedor: n.vendedor } : {}),
    } as Titulo;
  });
}

export interface TransacaoNotas extends TransacaoEstoque {
  lerNota(codigo: string): Promise<Nota | null>;
  /** As notas com esta chave ou com este número. */
  notasIguais(campo: 'chave' | 'numero', valor: string): Promise<Nota[]>;
  lerPessoa(codigo: string): Promise<AnyRecord | null>;
  lerPedido(codigo: string): Promise<Pedido | null>;
  lerExpedicao(codigo: string): Promise<Expedicao | null>;
  /** As cargas com linhas desta nota. */
  lerCargasDosPedidos(pedidos: string[]): Promise<Expedicao[]>;
  lerContador(nome: 'notas' | 'titulos'): Promise<number | null>;
  /** O próximo número da série, ou nulo quando o ERP ainda não numerou nenhuma. */
  lerNumeracao(chave: string): Promise<number | null>;
  /** O maior número entre as últimas notas próprias da série (as do Elevor). */
  maiorNumero(empresa: string, serie: string): Promise<number>;
  lerAbertos(tipo: 'P' | 'R'): Promise<AnyRecord[]>;
  titulosDaNota(nota: string): Promise<Titulo[]>;
  movimentosDaNota(nota: string): Promise<MovimentoKardex[]>;
  gravarNota(n: Nota, uid: string): void;
  gravarTitulo(t: Titulo, novo: boolean): void;
  gravarItensDoPedido(codigo: string, itens: ItemPedido[], uid: string): void;
  gravarItensDaCarga(codigo: string, itens: Expedicao['itens'], uid: string): void;
  /** Os códigos do produto nos fornecedores, e o fornecedor na lista do produto (por onde a tela acha os produtos dele). */
  gravarCodigosFornecedor(produto: string, codigos: AnyRecord[], fornecedor: string): void;
  gravarContador(nome: 'notas' | 'titulos', proximo: number): void;
  gravarNumeracao(chave: string, proximo: number): void;
  gravarAbertos(tipo: 'P' | 'R', itens: AnyRecord[]): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpNotasStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  catalogos(): Promise<CatalogosNota>;
  regras(): Promise<Omit<RegrasEstoque, 'hoje'>>;
  transacao<T>(fn: (t: TransacaoNotas) => Promise<T>): Promise<T>;
}

const agoraBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 19);

export function createErpNotasService(store: ErpNotasStore, hoje = hojeBrasilia, agora = agoraBrasilia) {
  const entrar = async (uid: string | undefined) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-comercial')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return uid;
  };
  const codigoDe = (data: unknown) => {
    const c = codigo((data as AnyRecord | null)?.codigo);
    if (!c) throw new HttpsError('invalid-argument', 'Nota inválida.');
    return c;
  };
  const recusar = (mensagem: string): never => { throw new HttpsError('failed-precondition', mensagem); };

  /** A nota nova, com tudo o que a natureza manda. */
  const gravar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; numero: string; titulos: number; movimentos: number; transferencia?: string }> => {
    const quem = await entrar(uid);
    const [catalogos, regras] = await Promise.all([store.catalogos(), store.regras()]);
    const c = conferirNota(data, catalogos, hoje());
    if (typeof c === 'string') throw new HttpsError('invalid-argument', c);
    const nat = catalogos.naturezas.get(c.nota.natureza)!;
    const destino = nat.naturezaTransferencia && nat.empresaTransferencia !== c.nota.empresa ? catalogos.naturezas.get(nat.naturezaTransferencia)! : null;

    return store.transacao(async (t) => {
      const base = c.nota;
      const pessoa = await t.lerPessoa(base.pessoa);
      if (!pessoa) recusar(`Não existe a pessoa ${base.pessoa}.`);
      const faltam = (await Promise.all([...new Set(base.itens.map((i) => i.produto))].map(async (p) => ((await t.lerProduto(p)) ? '' : p)))).filter(Boolean);
      if (faltam.length) recusar(`Não existe o produto ${faltam.join(', ')}.`);
      const transportador = String(objeto(base.transporte).transportador ?? '');
      if (transportador && !(await t.lerPessoa(transportador))) recusar(`Não existe o transportador ${transportador}.`);

      // A mesma nota não entra duas vezes: pela chave ou, sem ela, pelo número, a série e quem emitiu. A cancelada não conta.
      const serieDe = `${base.empresa}|${base.serie}`;
      let proximoNumero = 0;
      if (base.modelo === 'GER') {
        proximoNumero = (await t.lerNumeracao(serieDe)) ?? (await t.maiorNumero(base.empresa, 'GER')) + 1;
        base.numero = String(proximoNumero);
      } else {
        const emUso = (l: Nota[]) => l.find((n) => n.situacao === 'normal' && !n.transferencia?.origem);
        const pelaChave = base.chave ? emUso(await t.notasIguais('chave', base.chave)) : undefined;
        const peloNumero = emUso((await t.notasIguais('numero', base.numero)).filter((n) => (n.serie ?? '') === base.serie && Boolean(n.emissaoPropria) === base.emissaoPropria
          && (base.emissaoPropria ? n.empresa === base.empresa && n.modelo === base.modelo : n.pessoa === base.pessoa && n.modelo === base.modelo)));
        const igual = pelaChave ?? peloNumero;
        if (igual) recusar(`Esta nota já foi lançada (código ${igual.codigo}).`);
      }

      const pedidos = await Promise.all((base.pedidos ?? []).map(async (p) => {
        const lido = await t.lerPedido(p);
        if (!lido) return recusar(`Não existe o pedido ${p}.`);
        const nome = lido.numero || lido.codigo;
        if (lido.situacao === 'cancelado') recusar(`O pedido ${nome} está cancelado.`);
        if (lido.tipo !== 'V') recusar(`O pedido ${nome} é de compra.`);
        const r = comFaturado(lido, base, 1, sim(nat.remessaEntregaFutura));
        return typeof r === 'string' ? recusar(r) : r;
      }));

      const proximo = (await t.lerContador('notas')) ?? NUMERACAO_INICIAL;
      const nota: Nota = { ...base, codigo: String(proximo), ...(base.tipo === 'S' ? { entrega: { entregue: false } } : {}) } as Nota;
      const irma: Nota | null = destino ? {
        ...structuredClone(nota), codigo: String(proximo + 1), emissaoPropria: false, entrada: nota.saida ?? nota.entrada, empresa: nat.empresaTransferencia, natureza: nat.naturezaTransferencia, formasPagamento: [], transferencia: { origem: nota.codigo },
        itens: nota.itens.map((i) => { const e = estoquesDaNatureza(destino)[0]; return i.servico || !e ? i : { ...i, tipoEstoque: e.tipo, ...(e.tipo === '1' ? {} : { terceiro: nota.pessoa }) }; }),
      } : null;
      if (irma) { delete irma.saida; nota.transferencia = { destino: irma.codigo }; }

      const carga = c.expedicao ? await t.lerExpedicao(c.expedicao) : null;
      if (c.expedicao && !carga) recusar(`Não existe a expedição ${c.expedicao}.`);
      let linhasDaCarga: Expedicao['itens'] | null = null;
      if (carga) {
        if (carga.empresa !== nota.empresa) recusar('A nota sai pela empresa da expedição.');
        const daNota = (l: Expedicao['itens'][number]) => nota.itens.some((i) => i.pedido?.codigo === l.pedido && i.pedido.item === l.item);
        const presas = [...new Set((carga.itens ?? []).filter((l) => daNota(l) && l.nota).map((l) => l.nota!))];
        for (const n of presas) if ((await t.lerNota(n))?.situacao === 'normal') recusar(`A expedição ${carga.codigo} já tem a nota ${n} para esses itens.`);
        linhasDaCarga = (carga.itens ?? []).map((l) => (daNota(l) ? { ...l, nota: nota.codigo } : l));
        if (!linhasDaCarga.some((l) => l.nota === nota.codigo)) recusar('Nenhum item da nota está na expedição.');
      }

      const geraTitulo = nota.formasPagamento.length > 0 && Boolean(documentoDaNatureza(nat, nota.tipo));
      const primeiro = geraTitulo ? (await t.lerContador('titulos')) ?? NUMERACAO_INICIAL : 0;
      const titulos = geraTitulo ? titulosDaNota(nota, nat, String(pessoa!.nome ?? ''), nota.formasPagamento.map((_, k) => String(primeiro + k)), catalogos.situacoes) : [];
      for (const [k, x] of titulos.entries()) nota.formasPagamento[k].titulo = x.codigo;
      const lado = nota.tipo === 'E' ? 'P' : 'R';
      const abertos = titulos.length ? await t.lerAbertos(lado) : [];

      // O código do produto no fornecedor (do XML) fica no cadastro, para a próxima nota achar o produto sozinha.
      const ligacoes = new Map<string, AnyRecord[]>();
      if (!nota.emissaoPropria) for (const i of nota.itens) {
        const x = objeto(i.xml);
        if (!x.codigo || !(Number(x.quantidade) > 0)) continue;
        const atuais = ligacoes.get(i.produto) ?? lista((await t.lerProduto(i.produto))?.codigosFornecedor);
        const fator = r6(i.quantidade / Number(x.quantidade));
        const nova = { fornecedor: nota.pessoa, codigo: String(x.codigo), multiplicador: fator, divisor: 0, codigoBarras: '' };
        const velha = atuais.find((l) => l.fornecedor === nova.fornecedor && l.codigo === nova.codigo);
        if (velha && Math.abs(fatorDoFornecedor(velha) - fator) < 1e-4) continue;
        ligacoes.set(i.produto, [...atuais.filter((l) => l !== velha), { ...nova, codigoBarras: velha?.codigoBarras ?? '' }]);
      }

      const estoque = await prepararEstoque(t, quem, [...movimentosDaNota(nota, nat), ...(irma ? movimentosDaNota(irma, destino!) : [])], { ...regras, hoje: hoje() });
      estoque.gravar();
      for (const n of irma ? [nota, irma] : [nota]) {
        t.gravarNota(n, quem);
        t.gravarHistorico({ uid: quem, colecao: 'erp-notas', codigo: n.codigo, acao: 'inclusao', mudancas: { numero: { depois: n.numero }, valorTotal: { depois: n.valorTotal }, itens: { depois: n.itens.length }, natureza: { depois: n.natureza } } });
      }
      t.gravarContador('notas', proximo + (irma ? 2 : 1));
      if (proximoNumero) t.gravarNumeracao(serieDe, proximoNumero + 1);
      for (const x of titulos) {
        t.gravarTitulo(x, true);
        t.gravarHistorico({ uid: quem, colecao: 'erp-titulos', codigo: x.codigo, acao: 'inclusao', mudancas: { nota: { depois: nota.codigo }, valor: { depois: x.valor }, vencimento: { depois: x.vencimento } } });
      }
      if (titulos.length) {
        t.gravarContador('titulos', primeiro + titulos.length);
        t.gravarAbertos(lado, abertosAtualizados(abertos, titulos.map((x) => ({ codigo: x.codigo, titulo: x }))));
      }
      for (const p of pedidos) t.gravarItensDoPedido(p.codigo, p.itens, quem);
      if (carga && linhasDaCarga) t.gravarItensDaCarga(carga.codigo, linhasDaCarga, quem);
      for (const [produto, l] of ligacoes) t.gravarCodigosFornecedor(produto, l, nota.pessoa);
      return { codigo: nota.codigo, numero: nota.numero, titulos: titulos.length, movimentos: estoque.movimentos.length, ...(irma ? { transferencia: irma.codigo } : {}) };
    });
  };

  /** Cancela a nota: o estoque volta com data de hoje, os títulos sem baixa se cancelam, e o pedido e a carga ficam livres. */
  const cancelar = async (uid: string | undefined, data: unknown): Promise<{ codigo: string; movimentos: number; titulos: number }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    const motivo = linhaDeTexto((data as AnyRecord).motivo, 200);
    if (!motivo) throw new HttpsError('invalid-argument', 'Informe o motivo do cancelamento.');
    const [catalogos, regras] = await Promise.all([store.catalogos(), store.regras()]);
    return store.transacao(async (t) => {
      const nota = await t.lerNota(cod);
      if (!nota) throw new HttpsError('not-found', `Não existe a nota ${cod}.`);
      if (nota.situacao !== 'normal') recusar('A nota já está cancelada.');
      // A dupla da transferência (as do Elevor não se apontam: acham-se pelo número, a pessoa e a natureza).
      const nat = catalogos.naturezas.get(nota.natureza);
      const iguais = nota.transferencia?.origem || nota.transferencia?.destino ? [] : (await t.notasIguais('numero', nota.numero))
        .filter((n) => n.situacao === 'normal' && n.codigo !== cod && n.pessoa === nota.pessoa && (n.serie ?? '') === (nota.serie ?? '') && n.empresa !== nota.empresa);
      const origem = nota.transferencia?.origem ?? iguais.find((n) => catalogos.naturezas.get(n.natureza)?.naturezaTransferencia === nota.natureza)?.codigo;
      if (origem && (await t.lerNota(origem))?.situacao === 'normal') recusar(`Esta entrada veio da transferência da nota ${origem}: cancele aquela, e as duas se desfazem.`);
      const destino = nota.transferencia?.destino ?? (nat?.naturezaTransferencia ? iguais.find((n) => n.natureza === nat.naturezaTransferencia)?.codigo : undefined);
      const irma = destino ? await t.lerNota(destino) : null;
      const notas = irma?.situacao === 'normal' ? [nota, irma] : [nota];

      const titulos = (await t.titulosDaNota(cod)).filter((x) => !x.cancelamento);
      if (titulos.some((x) => x.baixas.length)) recusar('Há título desta nota com baixa: exclua a baixa antes de cancelar a nota.');
      const lado = nota.tipo === 'E' ? 'P' : 'R';
      const abertos = titulos.length ? await t.lerAbertos(lado) : [];
      const pedidos = (await Promise.all((nota.pedidos ?? []).map((p) => t.lerPedido(p)))).filter((p): p is Pedido => Boolean(p)).map((p) => comFaturado(p, nota, -1) as Pedido);
      const cargas = nota.pedidos?.length ? (await t.lerCargasDosPedidos(nota.pedidos)).filter((x) => (x.itens ?? []).some((l) => l.nota === cod)) : [];
      const feitos = (await Promise.all(notas.map(async (n) => semEstorno(await t.movimentosDaNota(n.codigo))))).flat().sort((a, b) => b.seq - a.seq);
      const estoque = await prepararEstoque(t, quem, feitos.map((m) => pedidoDeEstorno(m, hoje(), `nota ${nota.numero} cancelada`)), { ...regras, hoje: hoje() });
      estoque.gravar();
      for (const n of notas) {
        t.gravarNota({ ...n, situacao: 'cancelada', cancelamento: { motivo, quando: hoje() } }, quem);
        t.gravarHistorico({ uid: quem, colecao: 'erp-notas', codigo: n.codigo, acao: 'cancelamento', mudancas: { situacao: { antes: 'normal', depois: 'cancelada' }, motivo: { depois: motivo } } });
      }
      const depois = titulos.map((x): Titulo => ({ ...x, cancelamento: { motivo: `Nota cancelada: ${motivo}`.slice(0, 200), quando: hoje(), uid: quem }, saldo: 0, situacaoFinanceira: 'cancelado' }));
      for (const x of depois) {
        t.gravarTitulo(x, false);
        t.gravarHistorico({ uid: quem, colecao: 'erp-titulos', codigo: x.codigo, acao: 'cancelamento', mudancas: { cancelamento: { depois: x.cancelamento } } });
      }
      if (titulos.length) t.gravarAbertos(lado, abertosAtualizados(abertos, depois.map((x) => ({ codigo: x.codigo, titulo: x }))));
      for (const p of pedidos) t.gravarItensDoPedido(p.codigo, p.itens, quem);
      for (const x of cargas) t.gravarItensDaCarga(x.codigo, x.itens.map((l) => { const livre = { ...l }; if (l.nota === cod) delete livre.nota; return livre; }), quem);
      return { codigo: cod, movimentos: estoque.movimentos.length, titulos: titulos.length };
    });
  };

  /** Confirma a entrega da nota de saída (quando e quem recebeu) ou a desfaz. */
  const entrega = async (uid: string | undefined, data: unknown): Promise<{ codigo: string }> => {
    const quem = await entrar(uid);
    const cod = codigoDe(data);
    const b = data as AnyRecord;
    const desfazer = b.desfazer === true;
    const em = String(b.em || agora()).slice(0, 16);
    if (!desfazer && (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(em) || !dataValida(em.slice(0, 10)))) throw new HttpsError('invalid-argument', 'Data da entrega inválida.');
    if (!desfazer && em > agora()) throw new HttpsError('invalid-argument', 'A entrega não pode ser depois de agora.');
    const recebedor = linhaDeTexto(b.recebedor, 100);
    return store.transacao(async (t) => {
      const nota = await t.lerNota(cod);
      if (!nota) throw new HttpsError('not-found', `Não existe a nota ${cod}.`);
      if (nota.tipo !== 'S') recusar('Só a nota de saída tem entrega.');
      if (nota.situacao !== 'normal') recusar('A nota está cancelada.');
      const antes = objeto(nota.entrega);
      if (Boolean(antes.entregue) !== desfazer) recusar(desfazer ? 'A nota não está como entregue.' : 'A entrega já foi confirmada.');
      if (!desfazer && em.slice(0, 10) < nota.emissao) throw new HttpsError('invalid-argument', 'A entrega não pode ser antes da emissão.');
      const depois = desfazer ? { entregue: false } : { entregue: true, em, ...(recebedor ? { recebedor } : {}), por: quem };
      t.gravarNota({ ...nota, entrega: depois }, quem);
      t.gravarHistorico({ uid: quem, colecao: 'erp-notas', codigo: cod, acao: 'alteracao', mudancas: { entrega: { antes, depois } } });
      return { codigo: cod };
    });
  };

  return { gravar, cancelar, entrega };
}

/** Quantas unidades do estoque vêm em uma do fornecedor (o Elevor guarda multiplicador ou divisor; zero não conta). */
export const fatorDoFornecedor = (l: AnyRecord) => (Number(l.multiplicador) || 1) / (Number(l.divisor) || 1);

const mapa = (itens: unknown) => new Map(lista(itens).map((i) => [String(i.codigo), i as Item]));

const service = createErpNotasService({
  async getEmployee(uid) {
    const s = await db.collection('funcionarios').doc(uid).get();
    return s.exists ? s.data() : undefined;
  },
  async catalogos() {
    const nomes = ['empresas', 'naturezas-operacao', 'vendedores', 'plano-contas', 'centros-custo', 'contas-bancarias', 'situacoes-titulo'];
    const [empresas, naturezas, vendedores, planos, centros, contas, situacoes] = (await db.getAll(...nomes.map((n) => db.collection('erp-catalogos').doc(n)))).map((s) => mapa(s.get('itens')));
    return { empresas, naturezas, vendedores: new Set(vendedores.keys()), planos, centros, contas: new Set(contas.keys()), situacoes: new Set(situacoes.keys()) };
  },
  regras: async () => (await lerRegrasEstoque()).regras,
  transacao: (fn) => db.runTransaction(async (tx) => {
    const agora = () => FieldValue.serverTimestamp();
    const notas = db.collection('erp-notas');
    const contador = (nome: string) => db.collection('erp-contadores').doc(nome);
    const indice = (nome: string) => db.collection('erp-indices').doc(nome);
    const ler = async <T>(colecao: string, c: string) => { const s = await tx.get(db.collection(colecao).doc(c)); return s.exists ? (s.data() as T) : null; };
    const estoque = transacaoEstoque(tx);
    return fn({
      ...estoque,
      lerNota: (c) => ler<Nota>('erp-notas', c),
      notasIguais: async (campo, valor) => (await tx.get(notas.where(campo, '==', valor).limit(100))).docs.map((d) => d.data() as Nota),
      lerPessoa: (c) => ler<AnyRecord>('erp-pessoas', c),
      lerPedido: (c) => ler<Pedido>('erp-pedidos', c),
      lerExpedicao: (c) => ler<Expedicao>('erp-expedicoes', c),
      lerCargasDosPedidos: async (pedidos) => (await tx.get(db.collection('erp-expedicoes').where('pedidos', 'array-contains-any', pedidos.slice(0, 30)))).docs.map((d) => d.data() as Expedicao),
      async lerContador(nome) {
        const n = Number((await tx.get(contador(nome))).get('proximo'));
        return Number.isSafeInteger(n) && n >= NUMERACAO_INICIAL ? n : null;
      },
      async lerNumeracao(chave) {
        const n = Number(objeto((await tx.get(contador('nota-numeros'))).get('series'))[chave]);
        return Number.isSafeInteger(n) && n > 0 ? n : null;
      },
      // Só na primeira nota de cada série: as mais novas têm os maiores números.
      async maiorNumero(empresa, serie) {
        const s = await tx.get(notas.where('empresa', '==', empresa).where('serie', '==', serie).where('emissaoPropria', '==', true).orderBy('emissao', 'desc').limit(100));
        return Math.max(0, ...s.docs.map((d) => Number(d.get('numero')) || 0));
      },
      lerAbertos: async (tipo) => lista((await tx.get(indice(`titulos-abertos-${tipo}`))).get('itens')),
      titulosDaNota: async (c) => (await tx.get(db.collection('erp-titulos').where('nota', '==', c))).docs.map((d) => d.data() as Titulo),
      movimentosDaNota: (c) => movimentosDaOrigem(tx, 'nota', c),
      gravarNota(n, uid) { tx.set(notas.doc(n.codigo), { ...n, atualizadoPor: uid, atualizadoEm: agora() }); },
      gravarTitulo(t, novo) { tx.set(db.collection('erp-titulos').doc(t.codigo), { ...t, ...(novo ? { criadoEm: agora() } : {}), atualizadoEm: agora() }, { merge: !novo }); },
      gravarItensDoPedido(c, itens, uid) { tx.update(db.collection('erp-pedidos').doc(c), { itens, atualizadoPor: uid, atualizadoEm: agora() }); },
      gravarItensDaCarga(c, itens, uid) { tx.update(db.collection('erp-expedicoes').doc(c), { itens, atualizadoPor: uid, atualizadoEm: agora() }); },
      gravarCodigosFornecedor(produto, codigosFornecedor, f) { tx.update(db.collection('erp-produtos').doc(produto), { codigosFornecedor, fornecedores: FieldValue.arrayUnion(f) }); },
      gravarContador(nome, proximo) { tx.set(contador(nome), { proximo }, { merge: true }); },
      gravarNumeracao(chave, proximo) { tx.set(contador('nota-numeros'), { series: { [chave]: proximo } }, { merge: true }); },
      gravarAbertos(tipo, itens) { tx.set(indice(`titulos-abertos-${tipo}`), { itens }); },
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: agora() }); },
    });
  }),
});

const opcoes = { region: 'southamerica-east1' };
export const erpNotaGravar = onCall(opcoes, (request) => service.gravar(request.auth?.uid, request.data));
export const erpNotaCancelar = onCall(opcoes, (request) => service.cancelar(request.auth?.uid, request.data));
export const erpNotaEntrega = onCall(opcoes, (request) => service.entrega(request.auth?.uid, request.data));

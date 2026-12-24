import { hoje } from '../estoques/estoquesExemplo';
import { r2, r4, type ContagemErp } from '../estoques/estoquesRegras';
import { doCampo, novaChave, paraCampo } from '../pedidos/pedidosForm';
import type { ExpedicaoErp, PedidoErp } from '../pedidos/pedidosErp';
import type { EntradaPessoa } from '../pessoas/pessoasRegras';
import type { ProdutoErp } from '../produtos/produtosRegras';
import { codigoDaPessoa, type NotaErp } from './notasRegras';
import { soDigitos, type ItemNfe, type Nfe } from './nfeXml';

// O formulário da nota (Entrada de Fornecedor e Emissão; 2026-12-23) sem Firebase, para os testes (tests/erp-notas-real.test.ts): do XML, do
// pedido, da expedição ou de outra nota para os campos, e dos campos para o que a Function erpNotaGravar espera, que confere tudo de novo.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#gravação-da-nota.

type Natureza = Record<string, string>;
/** O limite da Function erpNotaGravar. */
const MAX_ITENS_NOTA = 200;
/** Os valores do documento por item: do XML vêm prontos; na nota digitada, o que se informa no total é repartido entre os itens. */
const VALORES = ['valorDesconto', 'valorAcrescimo', 'valorFrete', 'valorSeguro', 'valorDespesas', 'valorIpi', 'valorIcmsSt'] as const;
type Valor = (typeof VALORES)[number];
export type ItemFormNota = {
  chave: string; produto: string; descricao: string; servico: boolean; cfop: string; quantidade: string; valorUnitario: string; pedido?: { codigo: string; item: number };
  /** Quantas unidades do estoque vêm em uma da nota do fornecedor. */
  fator: string;
  /** O item como veio no XML: manda nas contas, e a quantidade do estoque é a dele vezes o fator. */
  xml?: ItemNfe;
};
export type FormaFormNota = { chave: string; forma: string; vencimento: string; banco: string; valor: string };
export type RateioForm = { chave: string; centro: string; subcentro: string; valor: string };
export const CAB_NOTA = {
  empresa: '', pessoa: '', natureza: '', modelo: '', numero: '', serie: '', chave: '', protocolo: '', autorizadaEm: '', emissao: '', movimento: '', horaSaida: '', vendedor: '', banco: '', plano: '',
  valorDesconto: '', valorAcrescimo: '', valorFrete: '', valorSeguro: '', valorDespesas: '', valorIpi: '', valorIcmsSt: '', irrf: '', inss: '', csll: '', pis: '', cofins: '', issqn: '',
  mensagem: '', mensagemAdicional: '', mensagemIcms: '', modalidade: '9', transportador: '', nomeTransportador: '', documentoTransportador: '', cidadeTransportador: '', placa: '', uf: '', motorista: '',
  pesoBruto: '', pesoLiquido: '', volumes: '', especie: '', marca: '', numeracao: '', expedicao: '',
};
export type CabNota = typeof CAB_NOTA;
/** `total` é o do XML, que manda; vazio, é a soma dos itens. */
export type FormNotaErp = { propria: boolean; cab: CabNota; itens: ItemFormNota[]; formas: FormaFormNota[]; rateio: RateioForm[]; total?: number };
export const RETENCOES = [['irrf', 'IRRF'], ['inss', 'INSS'], ['csll', 'CSLL'], ['pis', 'PIS'], ['cofins', 'COFINS'], ['issqn', 'ISSQN']] as const;

const v = (t: string) => { const x = doCampo(t); return Number.isNaN(x) ? 0 : x; };
const dinheiro = (x: number) => r2(Math.round(x * 1e6) / 1e6);
const soma = <T>(l: T[], f: (x: T) => number) => r2(l.reduce((s, x) => s + f(x), 0));
export const novaForma = (x: Partial<FormaFormNota> = {}): FormaFormNota => ({ chave: novaChave(), forma: '5', vencimento: '', banco: '', valor: '', ...x });
export const novoRateio = (x: Partial<RateioForm> = {}): RateioForm => ({ chave: novaChave(), centro: '', subcentro: '', valor: '', ...x });
export const novoItem = (x: Partial<ItemFormNota>): ItemFormNota => ({ chave: novaChave(), produto: '', descricao: '', servico: false, cfop: '', quantidade: '', valorUnitario: '', fator: '1', ...x });

export const formNotaVazio = (propria: boolean): FormNotaErp => ({
  propria, cab: { ...CAB_NOTA, modelo: propria ? '' : '55', emissao: hoje(), movimento: hoje() }, itens: [], formas: [], rateio: [novoRateio()],
});

// ---------------- natureza de operação

const sim = (x: string | undefined) => ['1', 'true'].includes(String(x ?? ''));
export const ehGerencialPropria = (f: Pick<FormNotaErp, 'propria'>, n: Natureza | undefined) => f.propria && n?.serie === 'GER';
/** Só com o tipo de documento a natureza gera títulos. */
export const geraTitulos = (n: Natureza | undefined) => Boolean(n && (n.tipo === 'E' ? n.tipoDocumentoPagar : n.tipoDocumentoReceber));
const FORMAS: Record<string, string> = { 1: 'pagaDinheiro', 2: 'pagaCheque', 3: 'pagaCartao', 4: 'pagaBoleto', 5: 'pagaAPrazo' };
/** As formas que a natureza permite; sem nenhuma marcada, todas. */
export function formasDaNatureza(n: Natureza | undefined): string[] {
  const marcadas = Object.keys(FORMAS).filter((f) => sim(n?.[FORMAS[f]]));
  return marcadas.length ? marcadas : Object.keys(FORMAS);
}
/** O que a natureza faz com o estoque, em palavras. */
export function efeitoNoEstoque(n: Natureza | undefined): string {
  if (!n) return '';
  if (n.naturezaTransferencia && n.empresaTransferencia) return `cria a segunda nota, que dá a entrada no estoque da empresa ${n.empresaTransferencia}`;
  const partes = ([['estoqueProprio', 'Próprio'], ['estoqueRetirado', 'Retirado (da pessoa da nota)'], ['estoqueFabrica', 'Fábrica (da pessoa da nota)']] as const)
    .filter(([k]) => ['+', '-'].includes(n[k])).sort(([a], [b]) => n[b].charCodeAt(0) - n[a].charCodeAt(0)).map(([k, r]) => `${n[k] === '+' ? 'entra no' : 'sai do'} ${r}`);
  return partes.length ? partes.join(' e ') : 'não mexe no estoque';
}
/** O CFOP da natureza no formato da nota ("5.101"), com a versão de ST quando o item tem. */
export function cfopDaNatureza(n: Natureza | undefined, dentro: boolean, st = false): string {
  const bruto = (st && (dentro ? n?.cfopDentroST : n?.cfopForaST)) || (dentro ? n?.cfopDentro : n?.cfopFora) || '';
  const d = soDigitos(bruto);
  return d.length === 4 ? `${d[0]}.${d.slice(1)}` : '';
}
/** Dentro ou fora do estado: pelo CFOP do fornecedor; sem ele, pela UF da pessoa (as três empresas são do RS). */
const dentroDoEstado = (i: ItemFormNota, pessoa: EntradaPessoa | undefined) => (i.xml?.cfop ? ['5', '1'].includes(i.xml.cfop[0]) : !pessoa?.uf || pessoa.uf === 'RS');
export const cfopDoItem = (i: ItemFormNota, n: Natureza | undefined, pessoa: EntradaPessoa | undefined) => i.cfop || cfopDaNatureza(n, dentroDoEstado(i, pessoa), Boolean(i.xml?.icmsSt));

/** Trocar a natureza leva o plano, a mensagem e o modelo dela; os CFOP escolhidos à mão ficam. */
export function comNatureza(f: FormNotaErp, n: Natureza | undefined, antes: Natureza | undefined): FormNotaErp {
  const modelo = !f.propria ? f.cab.modelo : n?.serie === 'GER' ? 'GER' : n?.serie === 'SE' ? 'NFS' : '55';
  const permitidas = formasDaNatureza(n);
  return {
    ...f, formas: f.formas.map((x) => (permitidas.includes(x.forma) ? x : { ...x, forma: permitidas.includes('5') ? '5' : permitidas[0] })),
    cab: {
      ...f.cab, natureza: n?.codigo ?? '', modelo, plano: n?.planoContas || f.cab.plano, serie: f.cab.serie || (modelo === 'NFS' ? 'SE' : ''),
      mensagem: !f.cab.mensagem || f.cab.mensagem === antes?.mensagemNotaFiscal ? n?.mensagemNotaFiscal ?? '' : f.cab.mensagem,
    },
  };
}

// ---------------- contas

export const quantidadeDoItem = (i: ItemFormNota) => (i.xml ? r4(i.xml.quantidade * v(i.fator)) : r4(v(i.quantidade)));
export const totalDoItemNota = (i: ItemFormNota) => (i.xml ? r2(i.xml.valorTotal) : dinheiro(v(i.quantidade) * v(i.valorUnitario)));
/** Reparte um valor pelos itens, na proporção do total deles; os centavos que sobram vão para o último com valor. */
export function repartir(total: number, pesos: number[]): number[] {
  const base = pesos.reduce((s, p) => s + p, 0);
  if (!total || !(base > 0)) return pesos.map(() => 0);
  const partes = pesos.map((p) => r2((total * p) / base));
  const ultimo = pesos.reduce((u, p, k) => (p > 0 ? k : u), 0);
  partes[ultimo] = r2(partes[ultimo] + total - partes.reduce((s, p) => s + p, 0));
  return partes;
}
const doXml = (x: ItemNfe): Record<Valor, number> => ({
  valorDesconto: x.desconto, valorAcrescimo: 0, valorFrete: x.frete, valorSeguro: x.seguro, valorDespesas: x.outros, valorIpi: x.ipi, valorIcmsSt: x.icmsSt,
});
/** Os valores por item: os do XML ou os do total, repartidos. */
function valoresPorItem(f: FormNotaErp): Array<Record<Valor, number>> {
  if (f.itens.some((i) => i.xml)) return f.itens.map((i) => (i.xml ? doXml(i.xml) : Object.fromEntries(VALORES.map((k) => [k, 0])) as Record<Valor, number>));
  const pesos = f.itens.map(totalDoItemNota);
  const partes = VALORES.map((k) => repartir(r2(v(f.cab[k])), pesos));
  return f.itens.map((_, n) => Object.fromEntries(VALORES.map((k, j) => [k, partes[j][n]])) as Record<Valor, number>);
}
export function totaisDaNota(f: FormNotaErp) {
  const porItem = valoresPorItem(f);
  const partes = Object.fromEntries(VALORES.map((k) => [k, soma(porItem, (x) => x[k])])) as Record<Valor, number>;
  const fcp = soma(f.itens, (i) => i.xml?.fcpSt ?? 0);
  const itens = soma(f.itens, totalDoItemNota);
  const retencoes = soma([...RETENCOES], ([k]) => v(f.cab[k]));
  const bruto = dinheiro(itens - partes.valorDesconto + partes.valorAcrescimo + partes.valorFrete + partes.valorSeguro + partes.valorDespesas + partes.valorIpi + partes.valorIcmsSt + fcp);
  // Na NFS-e própria o total já é sem as retenções, como no Elevor; na do fornecedor, elas saem só das parcelas.
  const liquida = f.propria && f.cab.modelo === 'NFS';
  const total = f.total ?? (liquida ? r2(bruto - retencoes) : bruto);
  return { itens, ...partes, retencoes, total, aPagar: liquida ? total : r2(total - retencoes), formas: soma(f.formas, (x) => v(x.valor)) };
}

// ---------------- de onde a nota vem

type Cadastros = { empresas: Array<Record<string, string>>; pessoas: Map<string, EntradaPessoa> };
const maisDias = (dia: string, dias: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 864e5).toISOString().slice(0, 10);

/** O XML nos campos: a entrada do fornecedor, ou a NF-e própria que o emissor já autorizou. Um texto diz por que não serve. */
export function formDoXml(x: Nfe, propria: boolean, c: Cadastros): FormNotaErp | string {
  const daEmpresa = propria ? x.emitente.documento : x.destinatario.documento;
  const empresa = c.empresas.find((e) => soDigitos(e.cnpj) === daEmpresa);
  if (!empresa) return propria ? 'Este XML não foi emitido por nenhuma das empresas.' : 'O destinatário deste XML não é nenhuma das empresas.';
  const documento = propria ? x.destinatario.documento : x.emitente.documento;
  const achadas = [...c.pessoas.values()].filter((p) => documento && soDigitos(p.documento) === documento);
  const pessoa = achadas.find((p) => p.ativo && (propria ? p.cliente : p.fornecedor)) ?? achadas.find((p) => p.ativo) ?? achadas[0];
  const t = x.transporte;
  const total = r2(x.totais.total);
  const parcelas = x.duplicatas.length ? x.duplicatas : [{ vencimento: propria ? x.emissao : maisDias(x.emissao, 30), valor: total }];
  return {
    propria, total,
    cab: {
      ...CAB_NOTA, empresa: empresa.codigo, pessoa: pessoa ? `${pessoa.codigo} - ${pessoa.nome}` : '', modelo: x.modelo, numero: String(x.numero), serie: x.serie ?? '', chave: x.chave ?? '',
      protocolo: x.protocolo ?? '', autorizadaEm: x.autorizadaEm ?? '', emissao: x.emissao, movimento: propria ? x.emissao : hoje(), mensagem: x.informacoes ?? '', mensagemAdicional: x.informacoesFisco ?? '',
      irrf: paraCampo(x.impostos.irrf, 2), inss: paraCampo(x.impostos.inss, 2), csll: paraCampo(x.impostos.csllRetido, 2), pis: paraCampo(x.impostos.pisRetido, 2), cofins: paraCampo(x.impostos.cofinsRetido, 2),
      issqn: paraCampo(x.impostos.issRetido, 2), modalidade: t.modalidade ?? '9', nomeTransportador: t.nome ?? '', documentoTransportador: t.documento ?? '', placa: t.placa ?? '', uf: t.uf ?? '',
      transportador: [...c.pessoas.values()].find((p) => p.transportador && t.documento && soDigitos(p.documento) === t.documento)?.codigo ?? '',
      volumes: paraCampo(t.volumes), pesoBruto: paraCampo(t.pesoBruto), pesoLiquido: paraCampo(t.pesoLiquido),
    },
    itens: x.itens.map((i) => novoItem({ descricao: i.descricao, xml: i, quantidade: paraCampo(i.quantidade), valorUnitario: paraCampo(i.valorUnitario, 10) })),
    formas: parcelas.map((d) => novaForma({ vencimento: d.vencimento, valor: paraCampo(d.valor, 2) })), rateio: [novoRateio()],
  };
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
/**
 * Liga os itens do XML aos produtos: pelo código do produto no fornecedor (com o fator que ficou guardado) ou pelo código de barras; na nota
 * própria, pelo código do ERP. O que não casa fica para a pessoa escolher.
 */
export function ligarItens(itens: ItemFormNota[], fornecedor: string, produtos: Array<Pick<ProdutoErp, 'codigo' | 'codigosFornecedor'>>, doErp: Map<string, { unidade: string; ativo: boolean }>, propria = false): ItemFormNota[] {
  return itens.map((i) => {
    if (i.produto || !i.xml) return i;
    if (propria) return doErp.has(i.xml.codigo) ? { ...i, produto: i.xml.codigo } : i;
    for (const p of produtos) {
      const l = (p.codigosFornecedor ?? []).find((c) => c.fornecedor === fornecedor && (c.codigo === i.xml!.codigo || Boolean(i.xml!.ean && c.codigoBarras === i.xml!.ean)));
      if (l) return { ...i, produto: p.codigo, fator: paraCampo((l.multiplicador || 1) / (l.divisor || 1), 6) };
    }
    return i;
  });
}
/** A unidade da nota não é a do estoque e o fator ficou em 1: pede atenção antes de gravar. */
export const fatorSuspeito = (i: ItemFormNota, unidade: string | undefined) =>
  Boolean(i.xml?.unidade && i.produto && unidade && v(i.fator) === 1 && semAcento(i.xml.unidade).replace(/[^A-Z0-9]/g, '') !== semAcento(unidade).replace(/[^A-Z0-9]/g, ''));

const doItemDoPedido = (p: PedidoErp, item: number, quantidade: number): ItemFormNota | null => {
  const i = p.itens?.find((x) => x.item === item);
  // O unitário já com o desconto do item: o pedido o guarda no total da linha.
  return i && quantidade > 0 ? novoItem({ produto: i.produto, quantidade: paraCampo(quantidade), valorUnitario: paraCampo(i.quantidade ? i.valorTotal / i.quantidade : i.valorUnitario, 6), pedido: { codigo: p.codigo, item } }) : null;
};
function cabDoPedido(p: PedidoErp, pessoas: Map<string, EntradaPessoa>): Partial<CabNota> {
  return {
    empresa: p.empresa ?? '', pessoa: p.cliente ? `${p.cliente} - ${pessoas.get(p.cliente)?.nome ?? ''}` : '', vendedor: p.vendedor ?? '', transportador: p.transportador ?? '', placa: p.placa ?? '',
    uf: p.ufPlaca ?? '', modalidade: p.modalidadeFrete || '9', volumes: paraCampo(p.volumesQuantidade), especie: p.volumesEspecie ?? '', numeracao: p.volumesNumeracao ?? '',
  };
}
/** O que falta faturar do pedido de venda; um texto diz por que não dá. */
export function formDoPedido(f: FormNotaErp, p: PedidoErp, pessoas: Map<string, EntradaPessoa>): FormNotaErp | string {
  const nome = p.numero || p.codigo;
  if (p.tipo !== 'V') return `O pedido ${nome} é de compra.`;
  if (p.situacao !== 'normal') return `O pedido ${nome} está cancelado.`;
  const itens = (p.itens ?? []).map((i) => doItemDoPedido(p, i.item, r4(i.quantidade - (i.faturado ?? 0)))).filter((i): i is ItemFormNota => i !== null);
  if (!itens.length) return `O pedido ${nome} já está todo faturado.`;
  return { ...f, total: undefined, itens, cab: { ...f.cab, ...cabDoPedido(p, pessoas), expedicao: '' }, rateio: [novoRateio({ centro: p.centro ?? '', subcentro: p.subcentro ?? '' })] };
}
/** O que a carga leva e ainda não tem nota, na quantidade carregada; a carga com pedidos de clientes diferentes vira uma nota por cliente. */
export function formDaExpedicao(f: FormNotaErp, x: ExpedicaoErp, pedidos: PedidoErp[], pessoas: Map<string, EntradaPessoa>): FormNotaErp | string {
  const porItem = new Map<string, number>();
  for (const l of (x.itens ?? []).filter((i) => !i.nota)) porItem.set(`${l.pedido}|${l.item}`, r4((porItem.get(`${l.pedido}|${l.item}`) ?? 0) + l.quantidade));
  const doPedido = (c: string) => pedidos.find((p) => p.codigo === c);
  const primeiro = doPedido([...porItem.keys()][0]?.split('|')[0] ?? '');
  if (!primeiro) return `A expedição ${x.codigo} não tem item sem nota.`;
  const itens = [...porItem].map(([k, q]) => { const [c, item] = k.split('|'); const p = doPedido(c); return p?.cliente === primeiro.cliente ? doItemDoPedido(p!, Number(item), q) : null; })
    .filter((i): i is ItemFormNota => i !== null);
  return {
    ...f, total: undefined, itens, rateio: [novoRateio({ centro: primeiro.centro ?? '', subcentro: primeiro.subcentro ?? '' })],
    cab: {
      ...f.cab, ...cabDoPedido(primeiro, pessoas), expedicao: x.codigo, ...(x.empresa ? { empresa: x.empresa } : {}), ...(x.transportador ? { transportador: x.transportador } : {}),
      ...(x.placa ? { placa: x.placa, uf: x.ufPlaca ?? '' } : {}), ...(x.motorista ? { motorista: x.motorista } : {}), ...(x.modalidadeFrete ? { modalidade: x.modalidadeFrete } : {}), mensagem: x.mensagemNota ?? f.cab.mensagem,
    },
  };
}
/** A nota de outra: as mesmas pessoa, natureza, itens e rateio, de hoje, sem o documento, os pedidos e os vencimentos. */
/** Os produtos contados, somados entre as contagens, ao preço de venda do cadastro (vazio quando não há, para digitar). */
export function formDasContagens(f: FormNotaErp, contagens: ContagemErp[], produtos: Map<string, { preco: number }>): FormNotaErp | string {
  const empresas = new Set(contagens.map((c) => c.empresa));
  if (empresas.size > 1) return 'As contagens são de empresas diferentes: fature uma empresa de cada vez.';
  const contado = new Map<string, number>();
  for (const i of contagens.flatMap((c) => c.itens ?? [])) contado.set(i.produto, r4((contado.get(i.produto) ?? 0) + (i.quantidade ?? 0)));
  const itens = [...contado].filter(([, q]) => q > 0).map(([produto, q]) => {
    const preco = produtos.get(produto)?.preco ?? 0;
    return novoItem({ produto, quantidade: paraCampo(q), valorUnitario: preco > 0 ? paraCampo(preco, 6) : '' });
  });
  if (!itens.length) return 'As contagens não têm produto com quantidade.';
  if (itens.length > MAX_ITENS_NOTA) return `São ${itens.length} produtos contados, e a nota leva até ${MAX_ITENS_NOTA}: marque menos contagens.`;
  return { ...f, total: undefined, itens, cab: { ...f.cab, empresa: contagens[0].empresa, expedicao: '' } };
}
export function formDaNota(n: NotaErp, pessoas: Map<string, EntradaPessoa>): FormNotaErp {
  const vazio = formNotaVazio(Boolean(n.emissaoPropria));
  const t = n.transporte ?? {};
  const valores = Object.fromEntries(VALORES.map((k) => [k, paraCampo(soma(n.itens ?? [], (i) => Number(i[k] ?? 0)), 2)]));
  return {
    ...vazio,
    cab: {
      ...vazio.cab, ...valores, empresa: n.empresa ?? '', pessoa: n.pessoa ? `${n.pessoa} - ${pessoas.get(n.pessoa)?.nome ?? ''}` : '', natureza: n.natureza ?? '', modelo: n.modelo ?? '', plano: n.plano ?? '',
      serie: n.emissaoPropria ? n.serie ?? '' : '', vendedor: n.vendedor ?? '', banco: n.banco ?? '', mensagem: n.mensagem ?? '', mensagemAdicional: n.mensagemAdicional ?? '', mensagemIcms: n.mensagemIcms ?? '',
      modalidade: t.modalidade || '9', transportador: t.transportador ?? '', placa: t.placa ?? '', uf: t.uf && t.uf !== '0' ? t.uf : '', motorista: t.motorista ?? '',
    },
    itens: (n.itens ?? []).map((i) => novoItem({
      produto: i.produto ?? '', descricao: i.descricao ?? '', servico: Boolean(i.servico), cfop: i.cfop ?? '', quantidade: paraCampo(i.quantidade),
      valorUnitario: paraCampo(i.quantidade ? (i.valorTotal ?? 0) / i.quantidade : i.valorUnitario, 6),
    })),
    rateio: n.rateio?.length ? n.rateio.map((l) => novoRateio({ centro: l.centro, subcentro: l.subcentro, valor: n.rateio!.length > 1 ? paraCampo(l.valor, 2) : '' })) : [novoRateio()],
  };
}

// ---------------- para a Function

const NUMEROS: Array<[keyof CabNota, string]> = [
  ['valorDesconto', 'Desconto'], ['valorAcrescimo', 'Acréscimo'], ['valorFrete', 'Frete'], ['valorSeguro', 'Seguro'], ['valorDespesas', 'Despesas Acessórias'], ['valorIpi', 'IPI'],
  ['valorIcmsSt', 'Substituição Tributária'], ...RETENCOES.map(([k, r]): [keyof CabNota, string] => [k, `${r} retido`]), ['pesoBruto', 'Peso Bruto'], ['pesoLiquido', 'Peso Líquido'], ['volumes', 'Volumes'],
];
/** O que vai para a Function; um texto diz o que falta ou o campo com número inválido, que a Function não teria como perceber. */
export function notaParaGravar(f: FormNotaErp, n: Natureza | undefined, pessoa: EntradaPessoa | undefined): Record<string, unknown> | string {
  const c = f.cab;
  for (const [k, rotulo] of NUMEROS) if (Number.isNaN(doCampo(c[k]))) return `${rotulo}: número inválido.`;
  if (c.pessoa.trim() && !codigoDaPessoa(c.pessoa)) return 'Escolha a pessoa da lista ou digite o código.';
  const semProduto = f.itens.filter((i) => !i.produto).length;
  if (semProduto) return `${semProduto === 1 ? 'Um item está' : `${semProduto} itens estão`} sem produto ligado (aba Produtos).`;
  const valores = valoresPorItem(f);
  const itens: unknown[] = [];
  for (const [k, i] of f.itens.entries()) {
    const quantidade = quantidadeDoItem(i);
    if (Number.isNaN(doCampo(i.xml ? i.fator : i.quantidade)) || !(quantidade > 0)) return `Item ${k + 1}: ${i.xml ? 'fator inválido' : 'informe a quantidade'}.`;
    if (!i.xml && Number.isNaN(doCampo(i.valorUnitario))) return `Item ${k + 1}: valor unitário inválido.`;
    const valorTotal = totalDoItemNota(i);
    const x = i.xml;
    itens.push({
      produto: i.produto, servico: i.servico, cfop: cfopDoItem(i, n, pessoa), quantidade, ...(i.descricao ? { descricao: i.descricao } : {}), ...(i.pedido ? { pedido: i.pedido } : {}),
      valorUnitario: x ? valorTotal / quantidade : v(i.valorUnitario), ...valores[k],
      // O total só vai quando é do documento; na digitada, a Function faz a conta.
      ...(x ? {
        valorTotal, cstCompleto: x.cst ?? '', baseIcms: x.baseIcms, aliquotaIcms: x.aliqIcms, valorIcms: x.icms, baseIcmsSt: x.baseSt, aliquotaIcmsSt: x.aliqSt, aliquotaIpi: x.aliqIpi, valorFcpSt: x.fcpSt,
        cstPis: x.cstPis ?? '', aliquotaPis: x.aliqPis, valorPis: x.pis, cstCofins: x.cstCofins ?? '', aliquotaCofins: x.aliqCofins, valorCofins: x.cofins,
        xml: { codigo: x.codigo, descricao: x.descricao, cfop: x.cfop ?? '', unidade: x.unidade ?? '', cst: x.cst ?? '', quantidade: x.quantidade, valorUnitario: x.valorUnitario, valorTotal: x.valorTotal },
      } : {}),
    });
  }
  const t = totaisDaNota(f);
  const formas = geraTitulos(n) ? f.formas : [];
  for (const [k, x] of formas.entries()) if (!(doCampo(x.valor) > 0)) return `Forma de pagamento ${k + 1}: informe o valor.`;
  // Um centro só leva o total da nota.
  const rateio = f.rateio.filter((l) => l.centro || l.valor);
  if (rateio.some((l) => Number.isNaN(doCampo(l.valor)))) return 'Centro de custo: valor inválido.';
  return {
    emissaoPropria: f.propria, empresa: c.empresa, pessoa: codigoDaPessoa(c.pessoa), natureza: c.natureza, modelo: c.modelo, numero: c.numero, serie: c.serie, chave: soDigitos(c.chave), protocolo: c.protocolo,
    autorizadaEm: c.autorizadaEm, emissao: c.emissao, movimento: c.movimento, horaSaida: f.propria ? c.horaSaida : '', vendedor: c.vendedor, banco: c.banco, plano: c.plano, mensagem: c.mensagem,
    mensagemAdicional: c.mensagemAdicional, mensagemIcms: c.mensagemIcms, itens, ...(f.total === undefined ? {} : { valorTotal: f.total }), retencoes: Object.fromEntries(RETENCOES.map(([k]) => [k, v(c[k])])),
    formasPagamento: formas.map((x) => ({ forma: x.forma, vencimento: x.vencimento || c.emissao, banco: x.banco, valor: r2(v(x.valor)) })),
    rateio: rateio.map((l) => ({ centro: l.centro, subcentro: l.subcentro, valor: rateio.length === 1 && !l.valor.trim() ? t.total : r2(v(l.valor)) })),
    transporte: {
      modalidade: c.modalidade, transportador: c.transportador, nome: c.nomeTransportador, documento: c.documentoTransportador, cidade: c.cidadeTransportador, placa: c.placa, uf: c.uf, motorista: c.motorista,
      pesoBruto: v(c.pesoBruto), pesoLiquido: v(c.pesoLiquido), volumes: { quantidade: v(c.volumes), especie: c.especie, marca: c.marca, numeracao: c.numeracao },
    },
    ...(c.expedicao && f.itens.some((i) => i.pedido) ? { expedicao: c.expedicao } : {}),
  };
}

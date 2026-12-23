import { data } from '../estoques/estoquesExemplo';

// Notas do ERP com dados reais (2026-12-23): os tipos de erp-notas e as regras puras da Consulta de Notas, da nota, do Controle de Entregas e
// das Notas em Trânsito (testes em tests/erp-notas-real.test.ts). A leitura fica em notasErp.ts. Campo ausente no documento vale vazio, zero
// ou falso, por isso quase tudo é opcional. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

export type EstoqueItemNota = { tipoEstoque: string; terceiro?: string };
/** A venda ou compra futura do item. */
export type FuturaItemNota = {
  tipo: string; situacao: string; quantidade?: number; devolvida?: number; remetida?: number; devolucaoRemessa?: number;
  movimentos?: Array<{ nota: string; item: string; data: string; tipo: string; quantidade: number; situacao: string }>;
};
export type ItemNota = {
  item?: number; produto?: string; descricao?: string; cfop?: string; quantidade?: number; valorUnitario?: number; valorTotal?: number; valorDesconto?: number;
  valorAcrescimo?: number; valorFrete?: number; valorSeguro?: number; valorDespesas?: number; custo?: number; custoMedio?: number; servico?: boolean; observacao?: string;
  cstCompleto?: string; csosn?: string; cstIpi?: string; cstPis?: string; cstCofins?: string;
  aliquotaIcms?: number; baseIcms?: number; valorIcms?: number; aliquotaIcmsSt?: number; baseIcmsSt?: number; valorIcmsSt?: number;
  aliquotaIpi?: number; baseIpi?: number; valorIpi?: number; aliquotaPis?: number; basePis?: number; valorPis?: number;
  aliquotaCofins?: number; baseCofins?: number; valorCofins?: number; aliquotaIssqn?: number; baseIssqn?: number; valorIssqn?: number;
  pedido?: { codigo?: string; item?: number }; origem?: { nota?: string; item?: string }; pedidoCliente?: string; itemPedidoCliente?: number;
  tipoEstoque?: string; terceiro?: string; estoques?: EstoqueItemNota[]; futura?: FuturaItemNota[]; xml?: Record<string, unknown>;
  cbsIbs?: { cst?: string; classificacao?: string; base?: number; aliquotaCbs?: number; cbs?: number; aliquotaIbsUf?: number; ibsUf?: number };
  [outro: string]: unknown;
};
export type FormaPagamentoNota = {
  forma: string; vencimento?: string; valor?: number; banco?: string; meio?: string; condicao?: string; titulo?: string; creditoTitulo?: number; observacao?: string;
  bandeira?: string; parcelaCartao?: number; totalParcelasCartao?: number; cheque?: { banco?: string; numero?: string; titular?: string };
};
export type NotaErp = {
  codigo: string; numero: string; serie?: string; modelo?: string; especie?: string; tipo: 'E' | 'S'; emissaoPropria?: boolean; situacao: 'normal' | 'cancelada' | 'denegada';
  emissao: string; entrada?: string; saida?: string; horaEmissao?: string; horaSaida?: string;
  empresa?: string; pessoa?: string; natureza?: string; cfop?: string; cfopServico?: string; plano?: string; vendedor?: string; banco?: string; cidade?: string;
  chave?: string; protocolo?: string; autorizadaEm?: string;
  nfse?: { id?: string; numero?: string; protocolo?: string; protocoloCancelamento?: string; autorizadaEm?: string; codigoVerificacao?: string; outrasDeducoes?: number };
  cancelamento?: { motivo?: string; motivoCodigo?: string; quando?: string; protocolo?: string };
  valorTotal?: number; valorProdutos?: number; valorServicos?: number; valorFrete?: number; valorSeguro?: number; valorDespesas?: number; valorDesconto?: number;
  valorAcrescimo?: number; valorIpi?: number; valorIcmsSt?: number;
  retencoes?: Record<string, number>;
  transporte?: {
    modalidade?: string; transportador?: string; nome?: string; documento?: string; placa?: string; uf?: string; cidade?: string; motorista?: string;
    pesoBruto?: number; pesoLiquido?: number; volumes?: { quantidade?: number; especie?: string; marca?: string; numeracao?: string };
  };
  entrega?: { entregue?: boolean; em?: string; recebedor?: string };
  itens?: ItemNota[]; pedidos?: string[]; formasPagamento?: FormaPagamentoNota[]; rateio?: Array<{ centro: string; subcentro: string; valor: number }>;
  referenciadas?: Array<{ nota: string; chave: string }>; cartasCorrecao?: Array<{ texto: string; chave: string; registradaEm: string; protocolo: string; sequencia: number }>;
  arquivos?: Array<{ data: string; descricao: string; nome: string }>;
  notaOrigem?: string; notaReferencia?: string; transferencia?: { origem?: string; destino?: string }; expedicao?: string;
  mensagem?: string; mensagemAdicional?: string; mensagemIcms?: string;
  [outro: string]: unknown;
};

// ---------------- rótulos

/** O modelo da nota; o que não foi identificado (03, 01) aparece pelo código. GER é a nota gerencial: não existe na SEFAZ. */
export const MODELOS_NOTA: Record<string, string> = { GER: 'Gerencial', 55: 'NF-e', NFS: 'NFS-e' };
export const rotuloModelo = (modelo: string | undefined) => (modelo ? MODELOS_NOTA[modelo] ?? `Modelo ${modelo}` : '');
export const ehGerencial = (n: Pick<NotaErp, 'modelo'>) => n.modelo === 'GER';
export const SITUACOES_NOTA: Record<NotaErp['situacao'], string> = { normal: 'Normal', cancelada: 'Cancelada', denegada: 'Denegada' };
/** A modalidade do frete, pelo código da NF-e. */
export const FRETES_NFE: Record<string, string> = {
  0: '0 - Por conta do emitente (CIF)', 1: '1 - Por conta do destinatário (FOB)', 2: '2 - Por conta de terceiros', 3: '3 - Próprio, por conta do remetente',
  4: '4 - Próprio, por conta do destinatário', 9: '9 - Sem frete',
};
/** As formas de pagamento do Elevor (o código é fixo no sistema). A 6 só aparece com o título do crédito usado. */
export const FORMAS_NOTA_ELEVOR: Record<string, string> = { 1: 'Dinheiro', 2: 'Cheque', 3: 'Cartão', 4: 'Boleto', 5: 'A Prazo', 6: 'Crédito' };
export const linkDaNota = (codigo: string) => `/erp/notas/${codigo}`;
export const numeroDaNota = (n: Pick<NotaErp, 'numero' | 'serie'>) => (n.serie ? `${n.numero}/${n.serie}` : n.numero);

// ---------------- datas

/** "AAAA-MM-DDThh:mm:ss", "AAAA-MM-DD" ou "dd/mm/aaaa hh:mm:ss" (como veio na NFS-e) → "dd/mm/aaaa hh:mm"; o que não é data volta como está. */
export function dataHora(v: string | undefined): string {
  if (!v) return '';
  const iso = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(v);
  if (iso) return `${data(iso[1])}${iso[2] ? ` ${iso[2]}` : ''}`;
  const br = /^(\d{2}\/\d{2}\/\d{4})(?: (\d{2}:\d{2}))?/.exec(v);
  return br ? `${br[1]}${br[2] ? ` ${br[2]}` : ''}` : v;
}
/** Quando a nota foi entregue. O Elevor marcou 01/01/2000 em quase todas: é "sem data", e volta vazio. */
export const entregueEm = (n: Pick<NotaErp, 'entrega'>) => (n.entrega?.em && !n.entrega.em.startsWith('2000-01-01') ? n.entrega.em : '');

// ---------------- Consulta de Notas

export const FILTRO_NOTAS = {
  tipo: '', empresa: '', numero: '', pessoa: '', de: '', ate: '', situacao: 'normal', modelo: '', serie: '', produto: '', descricaoProduto: '',
  natureza: '', compras: '1', vendas: '1', periodo: 'emissao', cfop: '', vendedor: '', mensagem: '', centro: '',
};
export type FiltroNotas = typeof FILTRO_NOTAS;
export type BuscaNotas =
  | { por: 'numero'; valor: string }
  | { por: 'chave'; valor: string }
  | { por: 'pessoa'; valor: string; campo: string; de: string; ate: string }
  | { por: 'periodo'; campo: string; de: string; ate: string };

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const contem = (texto: string, busca: string) => semAcento(texto).includes(semAcento(busca.trim()));

/** O código no começo de "1021 - NOME" (a escolha da lista) ou só "1021"; '' quando o texto é um nome. */
export const codigoDaPessoa = (texto: string) => /^\s*(\d+)\s*(?:-\s.*)?$/.exec(texto)?.[1] ?? '';

/** O que ler no banco: pela chave (44 dígitos), pelo número, pela pessoa ou pelo período; o texto diz o que falta. */
export function buscaDasNotas(f: FiltroNotas): BuscaNotas | string {
  const chave = f.numero.replace(/\D/g, '');
  if (chave.length === 44) return { por: 'chave', valor: chave };
  if (f.numero.trim()) return { por: 'numero', valor: f.numero.trim() };
  if (f.de && f.ate && f.de > f.ate) return 'O começo do período é depois do fim.';
  const campo = ['emissao', 'entrada', 'saida'].includes(f.periodo) ? f.periodo : 'emissao';
  const pessoa = codigoDaPessoa(f.pessoa);
  if (pessoa) return { por: 'pessoa', valor: pessoa, campo, de: f.de, ate: f.ate };
  if (!f.de && !f.ate) return 'Informe o número, o código do cliente ou o período.';
  return { por: 'periodo', campo, de: f.de, ate: f.ate };
}

/** Mais nova primeiro; no mesmo dia, o maior código. */
export const ordenarNotas = (lista: NotaErp[]) => [...lista].sort((a, b) => (b.emissao ?? '').localeCompare(a.emissao ?? '') || Number(b.codigo) - Number(a.codigo));

type Item = Record<string, string>;
/** Os cadastros que o filtro consulta: a nota só guarda códigos. */
export type CadastrosNotas = { naturezas: Map<string, Item>; nomePessoa: (codigo: string) => string; descricaoProduto: (codigo: string) => string };
export const naturezaDeCompra = (n: Item | undefined) => n?.compraMercadorias === '1' || n?.compraEntregaFutura === '1';
export const naturezaDeVenda = (n: Item | undefined) => n?.vendaMercadorias === '1' || n?.vendaEntregaFutura === '1';

function passaModelo(n: NotaErp, modelo: string): boolean {
  switch (modelo) {
    case '': return true;
    case 'outros': return !['GER', '55', 'NFS'].includes(n.modelo ?? '');
    case 'referenciada': return Boolean(n.referenciadas?.length);
    default: return n.modelo === modelo;
  }
}

/** O resto dos filtros, no navegador. Pelo número ou pela chave, o período e a situação não contam. */
export function filtrarNotas(notas: NotaErp[], f: FiltroNotas, c: CadastrosNotas): NotaErp[] {
  const direto = Boolean(f.numero.trim());
  const codigo = codigoDaPessoa(f.pessoa);
  const produto = f.produto.trim();
  return notas.filter((n) => {
    const nat = c.naturezas.get(n.natureza ?? '');
    const dia = String(n[f.periodo] ?? '');
    const itens = n.itens ?? [];
    return (direto || ((!f.de || dia >= f.de) && (!f.ate || (dia !== '' && dia <= f.ate)) && (!f.situacao || n.situacao === f.situacao)))
      && (!f.tipo || n.tipo === f.tipo) && (!f.empresa || n.empresa === f.empresa) && passaModelo(n, f.modelo) && (!f.serie.trim() || n.serie === f.serie.trim())
      && (!f.pessoa.trim() || (codigo ? n.pessoa === codigo : contem(c.nomePessoa(n.pessoa ?? ''), f.pessoa)))
      && (!f.natureza || n.natureza === f.natureza) && (f.compras === '1' || !naturezaDeCompra(nat)) && (f.vendas === '1' || !naturezaDeVenda(nat))
      && (!f.cfop.trim() || n.cfop === f.cfop.trim() || itens.some((i) => i.cfop === f.cfop.trim()))
      && (!f.vendedor || n.vendedor === f.vendedor) && (!f.centro || (n.rateio ?? []).some((r) => r.centro === f.centro))
      && (!f.mensagem.trim() || contem([n.mensagem, n.mensagemAdicional, n.mensagemIcms].filter(Boolean).join(' '), f.mensagem))
      && (!produto || itens.some((i) => i.produto === produto || (!/^\d+$/.test(produto) && contem(c.descricaoProduto(i.produto ?? ''), produto))))
      && (!f.descricaoProduto.trim() || itens.some((i) => contem(`${i.descricao ?? ''} ${c.descricaoProduto(i.produto ?? '')}`, f.descricaoProduto)));
  });
}

// ---------------- a nota

export type LinhaImposto = { rotulo: string; base: number; aliquota: number; valor: number };
const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
type DefImposto = [rotulo: string, valor: string, base?: string, aliquota?: string];
const montar = (origem: Record<string, unknown>, defs: DefImposto[]): LinhaImposto[] => defs
  .map(([rotulo, valor, base, aliquota]) => ({ rotulo, base: base ? n0(origem[base]) : 0, aliquota: aliquota ? n0(origem[aliquota]) : 0, valor: n0(origem[valor]) }))
  .filter((l) => l.valor);

/** Os impostos do cabeçalho que não são zero. */
export const impostosDaNota = (n: NotaErp) => montar(n, [
  ['ICMS', 'valorIcms'], ['ICMS isentas', 'valorIcmsIsentas'], ['ICMS outras', 'valorIcmsOutras'], ['ICMS da operação', 'valorIcmsOperacao'], ['ICMS diferido', 'valorIcmsDiferido'],
  ['ICMS desonerado', 'valorIcmsDesonerado'], ['ICMS ST', 'valorIcmsSt', 'baseIcmsSt'], ['Guia ST', 'valorGuiaSt'], ['DIFAL', 'valorDifal'], ['FCP', 'valorFcp', 'baseFcp'],
  ['FCP ST', 'valorFcpSt', 'baseFcpSt'], ['IPI', 'valorIpi', 'baseIpi'], ['PIS', 'valorPis'], ['COFINS', 'valorCofins'], ['ISSQN', 'valorIssqn', 'baseIssqn', 'aliquotaIssqn'],
]);
/** As retenções que não são zero. */
export const retencoesDaNota = (n: NotaErp) => montar(n.retencoes ?? {}, [
  ['IRRF', 'irrf', 'baseIrrf'], ['INSS', 'inss', 'baseInss'], ['CSLL', 'csll', 'baseCsll'], ['PIS', 'pis', 'basePis'], ['COFINS', 'cofins', 'baseCofins'], ['ISSQN', 'issqn', 'baseIssqn'],
]);
/** Os impostos do item que não são zero, com a CBS e o IBS. */
export const impostosDoItem = (i: ItemNota) => [...montar(i, [
  ['ICMS', 'valorIcms', 'baseIcms', 'aliquotaIcms'], ['ICMS isentas', 'valorIcmsIsentas'], ['ICMS outras', 'valorIcmsOutras'], ['ICMS da operação', 'valorIcmOperacao'],
  ['ICMS diferido', 'valorIcmDiferido', undefined, 'aliquotaIcmDiferido'], ['ICMS desonerado', 'valorIcmsDesonerado'], ['ICMS ST', 'valorIcmsSt', 'baseIcmsSt', 'aliquotaIcmsSt'],
  ['ICMS retido na compra', 'valorIcmsRetidoCompra'], ['DIFAL', 'valorDifal'], ['FCP', 'valorFcp', 'baseFcp', 'aliquotaFcp'], ['FCP ST', 'valorFcpSt', 'baseFcpSt', 'aliquotaFcpSt'],
  ['IPI', 'valorIpi', 'baseIpi', 'aliquotaIpi'], ['II', 'valorIi'], ['PIS', 'valorPis', 'basePis', 'aliquotaPis'], ['COFINS', 'valorCofins', 'baseCofins', 'aliquotaCofins'],
  ['ISSQN', 'valorIssqn', 'baseIssqn', 'aliquotaIssqn'], ['ISSQN retido', 'valorIssqnRetido', 'baseCalculoIssqnRetido'], ['IRRF', 'valorIrrf', 'baseCalculoIrrf', 'aliquotaIrrf'],
  ['INSS', 'valorInss', 'baseCalculoInss'], ['CSLL', 'valorCsll'], ['PIS retido', 'valorPisRetencao', undefined, 'aliquotaPisRetencao'],
  ['COFINS retida', 'valorCofinsRetencao', undefined, 'aliquotaCofinsRetencao'],
]), ...montar((i.stRetido ?? {}) as Record<string, unknown>, [['ICMS ST retido na compra', 'valor', 'base', 'aliquota']]),
...montar(i.cbsIbs ?? {}, [['CBS', 'cbs', 'base', 'aliquotaCbs'], ['IBS (UF)', 'ibsUf', 'base', 'aliquotaIbsUf']])];

/** CST e CSOSN do item, como vieram. */
export const cstDoItem = (i: ItemNota) => [i.cstCompleto, i.csosn].filter(Boolean).join(' / ');

/** O tipo de estoque do item (ou os vários, quando a venda sai do Próprio e entra no Retirado do cliente), com o terceiro. */
export const estoquesDoItem = (i: ItemNota): EstoqueItemNota[] => i.estoques ?? (i.tipoEstoque ? [{ tipoEstoque: i.tipoEstoque, ...(i.terceiro ? { terceiro: i.terceiro } : {}) }] : []);

const ROTULOS_XML: Array<[string, string]> = [
  ['cfop', 'CFOP'], ['quantidade', 'Quantidade'], ['unidade', 'Unidade'], ['fator', 'Fator'], ['valorUnitario', 'Unitário'], ['valorTotal', 'Total'], ['cst', 'CST'], ['csosn', 'CSOSN'],
  ['baseIcms', 'Base ICMS'], ['aliqIcms', 'ICMS %'], ['icms', 'ICMS'], ['reducaoBase', 'Redução %'], ['icmsDesonerado', 'ICMS desonerado'], ['valorIcmsDiferido', 'ICMS diferido'],
  ['mva', 'MVA %'], ['baseSt', 'Base ST'], ['aliqSt', 'ST %'], ['icmsSt', 'ST'], ['fcp', 'FCP'], ['fcpSt', 'FCP ST'], ['cstIpi', 'CST IPI'], ['baseIpi', 'Base IPI'], ['aliqIpi', 'IPI %'],
  ['ipi', 'IPI'], ['cstPis', 'CST PIS'], ['basePis', 'Base PIS'], ['aliqPis', 'PIS %'], ['pis', 'PIS'], ['cstCofins', 'CST COFINS'], ['baseCofins', 'Base COFINS'],
  ['aliqCofins', 'COFINS %'], ['cofins', 'COFINS'], ['valorCbs', 'CBS'], ['valorIbsEstadual', 'IBS (UF)'],
];
/** Os valores do XML do fornecedor, com rótulo. */
export function valoresDoXml(i: ItemNota): Array<[rotulo: string, valor: string | number]> {
  if (!i.xml) return [];
  const plano = i.xml;
  return ROTULOS_XML.filter(([k]) => typeof plano[k] === 'string' || typeof plano[k] === 'number').map(([k, r]) => [r, plano[k] as string | number]);
}

/** As outras notas que esta cita (a referenciada primeiro, porque tem a chave), sem repetir. */
export function notasLigadas(n: NotaErp): Array<{ rotulo: string; nota: string; chave: string }> {
  const lista = [
    ...(n.referenciadas ?? []).map((r) => ({ rotulo: 'Referenciada', nota: r.nota, chave: r.chave })), { rotulo: 'Nota de origem', nota: n.notaOrigem ?? '', chave: '' },
    { rotulo: 'Nota de referência', nota: n.notaReferencia ?? '', chave: '' }, { rotulo: 'Transferência', nota: n.transferencia?.origem ?? '', chave: '' },
  ];
  return lista.filter((l, k) => (l.nota || l.chave) && lista.findIndex((x) => (x.nota || x.chave) === (l.nota || l.chave)) === k);
}

// ---------------- Controle de Entregas

export const FILTRO_ENTREGAS_REAL = { empresa: '', pessoa: '', vendedor: '', numeros: [] as string[], documento: 'nota', transportador: '', de: '', ate: '', tipo: '' };
export type FiltroEntregasReal = typeof FILTRO_ENTREGAS_REAL;
/** Uma carga do índice (erp-indices/expedicoes). */
export type EntradaExpedicao = { codigo: string; data: string; empresa: string; status: string; placa: string; transportador: string; pedidos: string[]; quantidade: number };
/** As cargas dos pedidos da nota: o cabeçalho da nota do Elevor não aponta para a carga. */
export const cargasDaNota = (n: NotaErp, cargasPorPedido: Map<string, EntradaExpedicao[]>) =>
  [...new Map((n.pedidos ?? []).flatMap((p) => cargasPorPedido.get(p) ?? []).map((c) => [c.codigo, c])).values()];
/** O transportador da nota; sem ele, os das cargas dos pedidos dela. */
export function transportadoresDaNota(n: NotaErp, cargas: EntradaExpedicao[]): string[] {
  return n.transporte?.transportador ? [n.transporte.transportador] : [...new Set(cargas.map((c) => c.transportador).filter(Boolean))];
}
/** As notas de saída não canceladas. Pelos números (da nota ou do pedido), o período não conta. */
export function filtrarEntregas(notas: NotaErp[], f: FiltroEntregasReal, nomePessoa: (codigo: string) => string, transportadores: (n: NotaErp) => string[]): NotaErp[] {
  const codigo = codigoDaPessoa(f.pessoa);
  return ordenarNotas(notas.filter((n) => n.tipo === 'S' && n.situacao === 'normal' && (f.numeros.length > 0 || ((!f.de || n.emissao >= f.de) && (!f.ate || n.emissao <= f.ate)))
    && (!f.empresa || n.empresa === f.empresa) && (!f.vendedor || n.vendedor === f.vendedor) && (!f.transportador || transportadores(n).includes(f.transportador))
    && (!f.pessoa.trim() || (codigo ? n.pessoa === codigo : contem(nomePessoa(n.pessoa ?? ''), f.pessoa)))
    && (!f.tipo || (f.tipo === 'entregues') === Boolean(n.entrega?.entregue))));
}
export const quantidadeDaNota = (n: NotaErp) => Math.round((n.itens ?? []).reduce((s, i) => s + (i.quantidade ?? 0), 0) * 10000) / 10000;

// ---------------- Notas em Trânsito

/** O que a tela usa de erp-expedicoes. */
export type CargaErp = {
  codigo: string; status: string; empresa?: string; transportador?: string; placa?: string; dataSaida?: string; dataChegada?: string; itens?: Array<{ pedido?: string; nota?: string }>;
};
/** Em trânsito: carga finalizada, com saída e sem chegada (a regra do Elevor). */
export const emTransito = (c: CargaErp) => c.status === 'finalizada' && Boolean(c.dataSaida) && !c.dataChegada;
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000);

export type LinhaTransitoErp = { carga: CargaErp; nota: string; pedidos: string[]; dias: number };
/** Uma linha por nota da carga; os itens sem nota ligada viram uma linha "sem nota" por pedido. */
export function linhasEmTransito(cargas: CargaErp[], empresa: string, dia: string): LinhaTransitoErp[] {
  return cargas.filter((c) => emTransito(c) && (!empresa || c.empresa === empresa))
    .sort((a, b) => a.dataSaida!.localeCompare(b.dataSaida!) || Number(a.codigo) - Number(b.codigo))
    .flatMap((carga) => {
      const grupos = new Map<string, LinhaTransitoErp>();
      for (const i of carga.itens ?? []) {
        const chave = i.nota ? `n${i.nota}` : `p${i.pedido ?? ''}`;
        const linha = grupos.get(chave) ?? { carga, nota: i.nota ?? '', pedidos: [], dias: diasEntre(carga.dataSaida!, dia) };
        if (i.pedido && !linha.pedidos.includes(i.pedido)) linha.pedidos.push(i.pedido);
        grupos.set(chave, linha);
      }
      return [...grupos.values()];
    });
}

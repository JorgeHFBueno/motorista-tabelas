import { lerNumero, num, ORIGENS } from '../estoques/estoquesExemplo';
import type { Valores } from '../cadastros/cadastroSimples';

// Regras puras dos Produtos do ERP (2026-12-07; The Manuscript, 01_FIRESTORE/COLECOES/erp-produtos.md), sem Firebase, para os testes
// (tests/erp-produtos.test.ts): os tipos do produto e do índice, o filtro da consulta, os valores da ficha e o produto que vai para a
// Function erpProdutoGravar. Os hooks e a gravação ficam em produtosErp.ts.

/** O aviso das telas de Produtos enquanto a erp-* é teste. */
export const AVISO_PRODUTOS = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real. O estoque é a posição do backup: os movimentos virão com o módulo de Estoques.';

export type TipoProduto = 'peca' | 'insumo' | 'uso_consumo' | 'servico' | 'outro';
export const TIPOS: Record<TipoProduto, string> = { peca: 'Peça', insumo: 'Insumo', uso_consumo: 'Uso e consumo', servico: 'Serviço', outro: 'Outro' };
export const PARTES_INDICE = 4;

export type EntradaProduto = {
  codigo: string; descricao: string; reduzida: string; referencia: string; ncm: string; unidade: string; grupo: string; marca: string;
  tipo: TipoProduto; ativo: boolean; custo: number; preco: number; estoque: number;
};
/** O produto digitado: o código, ou a escolha da lista ("código - descrição"). Uma parte da descrição ainda não é um produto. */
export const produtoDigitado = (valor: string, produtos: Map<string, EntradaProduto>) => produtos.get(/^\s*(\d+)\s*(?:-|$)/.exec(valor)?.[1] ?? '');
/** Uma entrada do índice das formulações (erp-indices/formulacoes): o produto e os componentes de todas as fórmulas dele. */
export type EntradaFormulacoes = { produto: string; componentes: string[] };
/** Os tipos de estoque do Elevor (o 3 vem sempre com o cliente). */
export const TIPOS_ESTOQUE: Record<string, string> = { 1: 'Próprio', 2: 'Fábrica', 3: 'Retirado' };
export type EstoqueProduto = {
  empresa: string; tipo: string; cliente: string; saldo: number; custo: number; custoMedio: number; minimo: number; maximo: number;
  ultimaEntrada: string; ultimaSaida: string; ultimaCompra: string;
};
export type ItemFormulacao = { componente: string; quantidade: number; perda: number; ordem: number; porUnidade: boolean; arredondar: boolean };
export type FormulacaoProduto = { codigo: string; descricao: string; padrao: boolean; observacao: string; itens: ItemFormulacao[] };
export type ServicoProduto = {
  listaLC116: string; calcularISS: boolean; aliquotaISS: number; cnae: string; calcularIRRF: boolean; aliquotaIRRF: number; reterCSLL: boolean;
};
export type ProdutoErp = {
  codigo: string; descricao: string; descricaoReduzida: string; tipo: TipoProduto; grupo: string; marca: string; referencia: string;
  unidadeVenda: string; unidadeCompra: string; pesoBruto: number; pesoLiquido: number; largura: number; altura: number; comprimento: number;
  permiteVendaFracionada: boolean; ncm: string; cest: string; origem: string; observacoes: string; ativo: boolean; dataCadastro: string;
  custoCotacao: number; precoVenda: number; servico?: ServicoProduto;
  icms: Array<{ empresa: string; uf: string; cst: string; csosn: string; base: number; aliquota: number; mva: number }>;
  fornecedores: string[]; codigosFornecedor: Array<{ fornecedor: string; codigo: string; multiplicador: number; divisor: number; codigoBarras: string }>;
  estoques?: EstoqueProduto[]; formulacoes?: FormulacaoProduto[];
};

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** O código de um valor "código - texto" (ou o próprio valor). */
export const codigoDe = (valor: string) => valor.split(' - ')[0].trim();

export type CatalogosProduto = { grupos: Array<Record<string, string>>; marcas: string[]; unidades: Array<Record<string, string>>; caminhos: Map<string, string> };

// ---------------- Consulta

export type FiltrosProdutos = {
  busca: string; codigo: string; referencia: string; grupo: string; marca: string; tipo: string; situacao: 'ativos' | 'inativos' | 'todos';
  /** O estoque próprio: '' (todos), 'positivo', 'zerado' ou 'negativo'. */
  estoque: string;
  /** Código ou parte da descrição de um componente: os produtos em cuja formulação ele entra. */
  componente: string;
};
export const FILTROS_PADRAO: FiltrosProdutos = { busca: '', codigo: '', referencia: '', grupo: '', marca: '', tipo: '', situacao: 'ativos', estoque: '', componente: '' };
export const SINAIS_ESTOQUE = [{ valor: 'positivo', rotulo: 'Maior que zero' }, { valor: 'zerado', rotulo: 'Igual a zero' }, { valor: 'negativo', rotulo: 'Menor que zero' }];
const sinal = (v: number, s: string) => !s || (s === 'positivo' ? v > 0 : s === 'negativo' ? v < 0 : v === 0);

/** Os produtos em cuja formulação entra algum dos componentes (código exato ou parte da descrição, sem acento). */
export function comComponente(texto: string, entradas: EntradaProduto[], formulacoes: EntradaFormulacoes[]): Set<string> {
  const t = semAcento(texto.trim());
  const componentes = new Set(entradas.filter((p) => p.codigo === texto.trim() || semAcento(p.descricao).includes(t)).map((p) => p.codigo));
  return new Set(formulacoes.filter((f) => f.componentes.some((c) => componentes.has(c))).map((f) => f.produto));
}

/** Onde o produto entra como componente (os produtos, pelo índice das formulações). */
export const usadoEm = (codigo: string, formulacoes: EntradaFormulacoes[]) => formulacoes.filter((f) => f.componentes.includes(codigo)).map((f) => f.produto);

/** O grupo e todos os que estão dentro dele (o filtro por FILTROS traz também AR CABINE etc.). */
export function gruposDentro(grupos: Array<Record<string, string>>, codigo: string): Set<string> {
  const dentro = new Set([codigo]);
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const g of grupos) if (dentro.has(g.pai) && !dentro.has(g.codigo)) { dentro.add(g.codigo); mudou = true; }
  }
  return dentro;
}

/**
 * A consulta, como a do Elevor: Pesquisa (contém, sem acento, em código, descrição, descrição reduzida e referência), Código exato,
 * Referência (contém), Grupo (com os de dentro), Marca, Tipo, Situação, Estoque (o próprio: maior, igual ou menor que zero) e
 * Componente (as peças em cuja formulação ele entra); em ordem da descrição.
 */
export function filtrarProdutos(
  entradas: EntradaProduto[], f: FiltrosProdutos, grupos: Array<Record<string, string>>, formulacoes: EntradaFormulacoes[] = [],
): EntradaProduto[] {
  const busca = semAcento(f.busca.trim());
  const usam = f.componente.trim() ? comComponente(f.componente, entradas, formulacoes) : null;
  const referencia = semAcento(f.referencia.trim());
  const dentro = f.grupo ? gruposDentro(grupos, f.grupo) : null;
  return entradas.filter((p) => (!busca || [p.codigo, p.descricao, p.reduzida, p.referencia].some((v) => semAcento(v).includes(busca)))
    && (!f.codigo.trim() || p.codigo === f.codigo.trim())
    && (!referencia || semAcento(p.referencia).includes(referencia))
    && (!dentro || dentro.has(p.grupo))
    && (!f.marca || p.marca === f.marca)
    && (!f.tipo || p.tipo === f.tipo)
    && (f.situacao === 'todos' || p.ativo === (f.situacao === 'ativos'))
    && sinal(p.estoque ?? 0, f.estoque)
    && (!usam || usam.has(p.codigo)))
    .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR') || Number(a.codigo) - Number(b.codigo));
}

// ---------------- Ficha

/** Os rótulos da ficha (o lerCampos lê pelo rótulo). */
export const R = {
  descricao: 'Descrição', reduzida: 'Descrição Reduzida', tipo: 'Tipo', grupo: 'Grupo', marca: 'Marca', referencia: 'Referência',
  unidadeVenda: 'Unidade Venda', unidadeCompra: 'Unidade Compra', pesoBruto: 'Peso Bruto (Kg)', pesoLiquido: 'Peso Líquido (Kg)',
  fracionada: 'Permite Venda Fracionada', ativo: 'Ativo', largura: 'Largura (m)', altura: 'Altura (m)', comprimento: 'Comprimento (m)',
  observacoes: 'Observações', ncm: 'NCM', cest: 'CEST', origem: 'Origem', lc116: 'Item da LC 116', calcularISS: 'Calcular ISS',
  aliquotaISS: 'Alíquota ISS', cnae: 'CNAE', calcularIRRF: 'Calcular IRRF', aliquotaIRRF: 'Alíquota IRRF', reterCSLL: 'Reter CSLL',
  precoVenda: 'Preço Venda', custo: 'Custo da Última Cotação',
} as const;

export const opcaoGrupo = (codigo: string, caminhos: Map<string, string>) => (codigo ? `${codigo} - ${caminhos.get(codigo) ?? ''}` : '');
export const opcaoUnidade = (sigla: string, unidades: Array<Record<string, string>>) => {
  const u = unidades.find((x) => x.sigla === sigla);
  return sigla ? `${sigla} - ${u?.descricao ?? ''}` : '';
};
const sim = (b: boolean | undefined) => (b ? 'Sim' : '');

/** Os valores da ficha (texto, pelo rótulo) de um produto; no novo, os padrões (ativo, origem nacional). */
export function valoresDoProduto(p: ProdutoErp | null, cat: Pick<CatalogosProduto, 'caminhos' | 'unidades'>): Valores {
  if (!p) return { [R.ativo]: 'Sim', [R.origem]: ORIGENS[0], [R.tipo]: TIPOS.outro };
  const s = p.servico;
  return {
    [R.descricao]: p.descricao, [R.reduzida]: p.descricaoReduzida, [R.tipo]: TIPOS[p.tipo] ?? TIPOS.outro, [R.grupo]: opcaoGrupo(p.grupo, cat.caminhos),
    [R.marca]: p.marca, [R.referencia]: p.referencia, [R.unidadeVenda]: opcaoUnidade(p.unidadeVenda, cat.unidades),
    [R.unidadeCompra]: opcaoUnidade(p.unidadeCompra, cat.unidades), [R.pesoBruto]: num(p.pesoBruto), [R.pesoLiquido]: num(p.pesoLiquido),
    [R.fracionada]: sim(p.permiteVendaFracionada), [R.ativo]: sim(p.ativo), [R.largura]: num(p.largura), [R.altura]: num(p.altura),
    [R.comprimento]: num(p.comprimento), [R.observacoes]: p.observacoes, [R.ncm]: p.ncm, [R.cest]: p.cest,
    [R.origem]: ORIGENS.find((o) => codigoDe(o) === p.origem) ?? p.origem, [R.precoVenda]: num(p.precoVenda), [R.custo]: num(p.custoCotacao),
    ...(s ? {
      [R.lc116]: s.listaLC116, [R.calcularISS]: sim(s.calcularISS), [R.aliquotaISS]: num(s.aliquotaISS), [R.cnae]: s.cnae,
      [R.calcularIRRF]: sim(s.calcularIRRF), [R.aliquotaIRRF]: num(s.aliquotaIRRF), [R.reterCSLL]: sim(s.reterCSLL),
    } : {}),
  };
}

/** O produto que vai para a Function, a partir dos valores da ficha; ou a mensagem do primeiro problema. */
export function produtoDaFicha(v: Valores): Record<string, unknown> | string {
  for (const r of [R.descricao, R.grupo, R.unidadeVenda, R.unidadeCompra, R.origem]) if (!(v[r] ?? '').trim()) return `Informe ${r}.`;
  const numero = (r: string): number | string => {
    const t = (v[r] ?? '').trim();
    if (!t) return 0;
    const n = lerNumero(t);
    return n === undefined || n < 0 ? `${r}: informe um número de 0 em diante.` : n;
  };
  const numeros: Record<string, number> = {};
  for (const [campo, rotulo] of [['pesoBruto', R.pesoBruto], ['pesoLiquido', R.pesoLiquido], ['largura', R.largura], ['altura', R.altura],
    ['comprimento', R.comprimento], ['precoVenda', R.precoVenda], ['custoCotacao', R.custo], ['aliquotaISS', R.aliquotaISS], ['aliquotaIRRF', R.aliquotaIRRF]] as const) {
    const n = numero(rotulo);
    if (typeof n === 'string') return n;
    numeros[campo] = n;
  }
  const tipo = (Object.entries(TIPOS).find(([, rotulo]) => rotulo === v[R.tipo])?.[0] ?? 'outro') as TipoProduto;
  const servico: ServicoProduto = {
    listaLC116: (v[R.lc116] ?? '').trim(), calcularISS: v[R.calcularISS] === 'Sim', aliquotaISS: numeros.aliquotaISS, cnae: (v[R.cnae] ?? '').trim(),
    calcularIRRF: v[R.calcularIRRF] === 'Sim', aliquotaIRRF: numeros.aliquotaIRRF, reterCSLL: v[R.reterCSLL] === 'Sim',
  };
  const temServico = tipo === 'servico' || Object.values(servico).some(Boolean);
  return {
    descricao: v[R.descricao] ?? '', descricaoReduzida: v[R.reduzida] ?? '', referencia: v[R.referencia] ?? '', observacoes: v[R.observacoes] ?? '',
    ncm: (v[R.ncm] ?? '').replace(/\D/g, ''), cest: (v[R.cest] ?? '').replace(/\D/g, ''), origem: codigoDe(v[R.origem] ?? ''),
    pesoBruto: numeros.pesoBruto, pesoLiquido: numeros.pesoLiquido, largura: numeros.largura, altura: numeros.altura, comprimento: numeros.comprimento,
    custoCotacao: numeros.custoCotacao, precoVenda: numeros.precoVenda,
    permiteVendaFracionada: v[R.fracionada] === 'Sim', ativo: v[R.ativo] === 'Sim', tipo,
    grupo: codigoDe(v[R.grupo] ?? ''), marca: v[R.marca] ?? '', unidadeVenda: codigoDe(v[R.unidadeVenda] ?? ''), unidadeCompra: codigoDe(v[R.unidadeCompra] ?? ''),
    ...(temServico ? { servico } : {}),
  };
}


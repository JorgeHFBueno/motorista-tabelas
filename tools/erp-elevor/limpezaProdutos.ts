/* Limpeza de Produtos (ficha de 2026-12-07; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"):
 * 360-produtos e as filhas que vivem dentro do produto (ICMS, fornecedores, códigos no fornecedor, preço de venda e, desde a ficha de
 * Estoques e Formulações de 2026-12-08, a posição de estoque e as formulações) → erp-produtos/{codigo}, o índice compacto
 * erp-indices/produtos-0..3 (a consulta lê só ele), o índice das formulações erp-indices/formulacoes ("usado em" e ciclo) e o
 * contador erp-contadores/produtos. Funções puras: o limpar.ts lê as 360-*, chama produtosDoElevor e grava. O ICMS ST retido fica para Notas. */
import type { Linha } from './bruto360';
import { mapaDeMarcas } from './limpeza';

export const PARTES_INDICE_PRODUTOS = 4;
/** A parte do índice em que o produto fica: o código módulo 4 (a Function erpProdutoGravar usa a mesma conta). */
export const parteDoIndice = (codigo: string) => `produtos-${Number(codigo) % PARTES_INDICE_PRODUTOS}`;

/**
 * O dígito verificador do código do produto (módulo 11, pesos 2 a 9 da direita para a esquerda; resto 0 ou 1 dá 0): o código do
 * Elevor é a base seguida do dígito (base 1000 → 10006). A Function erpProdutoGravar dá os códigos novos do mesmo jeito.
 */
export function digitoVerificador(base: number): number {
  const soma = String(base).split('').reverse().reduce((s, d, i) => s + Number(d) * (2 + (i % 8)), 0);
  const resto = 11 - (soma % 11);
  return resto >= 10 ? 0 : resto;
}
/** O código tem o dígito verificador certo (todos os do Elevor menos o 999999, DESPESAS, digitado à mão). */
export const codigoComDigito = (codigo: string) => /^\d{2,}$/.test(codigo) && digitoVerificador(Number(codigo.slice(0, -1))) === Number(codigo.slice(-1));

export type TipoProduto = 'peca' | 'insumo' | 'uso_consumo' | 'servico' | 'outro';
/** O tipo pelo grupo raiz (o Elevor não tem tipo): pelo código do grupo de primeiro nível. */
export const TIPO_DO_GRUPO_RAIZ: Record<string, TipoProduto> = {
  6: 'peca', 5: 'peca', // PRÉ-FABRICADOS, ARTEFATOS
  1: 'insumo', 35: 'insumo', // MATÉRIA-PRIMA, ESTRUTURA METÁLICA
  3: 'uso_consumo', 16: 'uso_consumo', 42: 'uso_consumo', // ALMOXARIFADO, VEÍCULOS, MAQUINÁRIO
  2: 'servico', // SERVIÇOS
  14: 'outro', // ESTOQUE INATIVO
};
/** O grupo ESTOQUE INATIVO: os produtos dele entram inativos (ficha de Produtos, decisão a). */
export const GRUPO_ESTOQUE_INATIVO = '14';

export type IcmsProduto = { empresa: string; uf: string; cst: string; csosn: string; base: number; aliquota: number; mva: number };
export type CodigoFornecedor = { fornecedor: string; codigo: string; multiplicador: number; divisor: number; codigoBarras: string };
export type ServicoProduto = {
  listaLC116: string; calcularISS: boolean; aliquotaISS: number; cnae: string; calcularIRRF: boolean; aliquotaIRRF: number; reterCSLL: boolean;
};
/**
 * A posição de estoque do Elevor (360-produtos-estoque, backup de 18/03/2026) por empresa, tipo (1 Próprio, 2 Fábrica, 3 Retirado,
 * este sempre com o cliente) e cliente. Só leitura até o módulo de Estoques: na virada, a posição da puxada real vira o saldo inicial.
 */
export type EstoqueProduto = {
  empresa: string; tipo: string; cliente: string; saldo: number; custo: number; custoMedio: number; minimo: number; maximo: number;
  ultimaEntrada: string; ultimaSaida: string; ultimaCompra: string;
};
/** Um item da formulação: o componente (código do produto), a quantidade por unidade produzida, a perda e as duas caixas do Elevor. */
export type ItemFormulacao = { componente: string; quantidade: number; perda: number; ordem: number; porUnidade: boolean; arredondar: boolean };
export type FormulacaoProduto = { codigo: string; descricao: string; padrao: boolean; observacao: string; itens: ItemFormulacao[] };
export type ProdutoErp = {
  codigo: string; descricao: string; descricaoReduzida: string; tipo: TipoProduto; grupo: string; marca: string; referencia: string;
  unidadeVenda: string; unidadeCompra: string; pesoBruto: number; pesoLiquido: number; largura: number; altura: number; comprimento: number;
  permiteVendaFracionada: boolean; ncm: string; cest: string; origem: string; observacoes: string; ativo: boolean; dataCadastro: string;
  custoCotacao: number; precoVenda: number; servico?: ServicoProduto;
  icms: IcmsProduto[]; fornecedores: string[]; codigosFornecedor: CodigoFornecedor[];
  estoques: EstoqueProduto[]; formulacoes: FormulacaoProduto[];
};
/** Uma entrada do índice compacto: o que a consulta mostra e filtra. */
export type EntradaIndiceProduto = {
  codigo: string; descricao: string; reduzida: string; referencia: string; ncm: string; unidade: string; grupo: string; marca: string;
  tipo: TipoProduto; ativo: boolean; custo: number; preco: number; estoque: number;
};
/** Uma entrada do índice das formulações: o produto e os componentes de todas as fórmulas dele. */
export type EntradaFormulacoes = { produto: string; componentes: string[] };

/** O estoque próprio (tipo 1) somado nas empresas: a coluna Estoque da consulta (a Function erpProdutoGravar faz a mesma conta). */
export const estoqueProprio = (estoques: EstoqueProduto[]) => Math.round(estoques.filter((e) => e.tipo === '1').reduce((t, e) => t + e.saldo, 0) * 10000) / 10000;

const texto = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const numero = (v: unknown) => { const n = Number(v ?? 0); return Number.isFinite(n) ? n : 0; };
const verdade = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true';
const porProduto = (linhas: Linha[]) => {
  const mapa = new Map<string, Linha[]>();
  for (const l of linhas) mapa.set(String(l.CodProdutos), [...(mapa.get(String(l.CodProdutos)) ?? []), l]);
  return mapa;
};

/** O HTML do campo Texto do Elevor em texto simples: imagens fora, quebras de linha mantidas, entidades decodificadas. */
export function textoDoHtml(html: unknown): string {
  const ENTIDADES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return String(html ?? '')
    .replace(/<img[^>]*>/gi, '')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => (e.startsWith('#') ? String.fromCodePoint(Number(e.slice(1))) : ENTIDADES[e.toLowerCase()] ?? m))
    .split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n');
}

/** O item da Lista de Serviços da LC 116 no formato "07.02" (o Elevor tem "0702", "702" e "07.02"). */
export function itemLC116(v: unknown): string {
  const d = String(v ?? '').replace(/\D/g, '');
  if (!d) return '';
  const quatro = d.padStart(4, '0');
  return `${quatro.slice(0, 2)}.${quatro.slice(2)}`;
}

/** O serviço do produto, só quando alguma coluna de serviço está preenchida. */
function servicoDe(p: Linha): ServicoProduto | undefined {
  const s: ServicoProduto = {
    listaLC116: itemLC116(p.ListServLC116), calcularISS: verdade(p.CalcularISSQN), aliquotaISS: numero(p.AliquotaISSQN),
    cnae: String(p.CNAE ?? '').replace(/\D/g, ''), calcularIRRF: verdade(p.CalcularIRRF), aliquotaIRRF: numero(p.AliquotaIRRF), reterCSLL: verdade(p.ReterCSLL),
  };
  return s.listaLC116 || s.calcularISS || s.aliquotaISS || s.cnae || s.calcularIRRF || s.aliquotaIRRF || s.reterCSLL ? s : undefined;
}

/** O grupo de primeiro nível de cada grupo (pelo CodGrupoPai do Elevor). */
function raizes(grupos: Linha[]): Map<string, string> {
  const pai = new Map(grupos.map((g) => [String(g.Cod), String(g.CodGrupoPai ?? '0')]));
  const raiz = (c: string, passos = 0): string => (pai.get(c) && pai.get(c) !== '0' && passos < pai.size ? raiz(pai.get(c)!, passos + 1) : c);
  return new Map([...pai.keys()].map((c) => [c, raiz(c)]));
}

export type FontesProdutos = {
  produtos: Linha[]; marcas: Linha[]; grupos: Linha[]; icms: Linha[]; fornecedores: Linha[]; associar: Linha[]; precos: Linha[];
  estoque: Linha[]; formulacoes: Linha[]; componentes: Linha[];
};

const dataDe = (v: unknown) => { const d = String(v ?? '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !d.startsWith('1900') ? d : ''; };

/** As linhas de estoque do produto com algum dado (saldo, custo, mínimo/máximo), em ordem de empresa, tipo e cliente. */
export function estoquesDe(linhas: Linha[]): EstoqueProduto[] {
  return linhas.map((e) => ({
    empresa: String(e.CodEmpresas ?? ''), tipo: String(e.TipoEstoque ?? ''), cliente: ['0', '', 'null'].includes(String(e.CodClientes ?? '')) ? '' : String(e.CodClientes),
    saldo: numero(e.EstoqueAtual), custo: numero(e.Custo), custoMedio: numero(e.CustoMedio), minimo: numero(e.EstoqueMinimo), maximo: numero(e.EstoqueMaximo),
    ultimaEntrada: dataDe(e.DataUltimaEntrada), ultimaSaida: dataDe(e.DataUltimaSaida), ultimaCompra: dataDe(e.DataUltimaCompra),
  })).filter((e) => e.saldo || e.custo || e.custoMedio || e.minimo || e.maximo)
    .sort((a, b) => Number(a.empresa) - Number(b.empresa) || Number(a.tipo) - Number(b.tipo) || Number(a.cliente || 0) - Number(b.cliente || 0));
}

/** As formulações do produto (a padrão primeiro), cada uma com os itens em ordem. */
export function formulacoesDe(formulacoes: Linha[], itensPorFormulacao: Map<string, Linha[]>): FormulacaoProduto[] {
  return formulacoes.map((f) => ({
    codigo: String(f.Cod), descricao: texto(f.Descricao), padrao: verdade(f.Padrao), observacao: texto(f.Observacao),
    itens: (itensPorFormulacao.get(String(f.Cod)) ?? []).map((i) => ({
      componente: String(i.CodComponentes ?? ''), quantidade: numero(i.Quantidade), perda: numero(i.PercentualPerda), ordem: numero(i.Ordem),
      porUnidade: verdade(i.CalcularQuantidadePorUnidade), arredondar: verdade(i.ArredondarQuantidade),
    })).filter((i) => i.componente).sort((a, b) => a.ordem - b.ordem || Number(a.componente) - Number(b.componente)),
  })).sort((a, b) => Number(b.padrao) - Number(a.padrao) || Number(a.codigo) - Number(b.codigo));
}

/** Um produto do Elevor (com as filhas dele) no formato do ERP. */
export function produtoDoElevor(p: Linha, ctx: {
  marcas: Map<string, string>; raiz: Map<string, string>; icms: Linha[]; fornecedores: Linha[]; associar: Linha[]; precos: Linha[];
  estoque?: Linha[]; formulacoes?: Linha[]; itensPorFormulacao?: Map<string, Linha[]>;
}): ProdutoErp {
  const codigo = String(p.Cod);
  const grupo = String(p.CodProdutosGrupos ?? '');
  const descricao = texto(p.Descricao);
  const ncm = String(p.NCM ?? '').replace(/\D/g, '');
  const cest = String(p.CEST ?? '').replace(/\D/g, '');
  const preco = ctx.precos.filter((x) => String(x.CodProdutosPrecosTipos) === '1').sort((a, b) => numero(a.CodEmpresas) - numero(b.CodEmpresas))[0];
  const produto: ProdutoErp = {
    codigo, descricao, descricaoReduzida: texto(p.DescricaoReduzida), tipo: TIPO_DO_GRUPO_RAIZ[ctx.raiz.get(grupo) ?? ''] ?? 'outro', grupo,
    marca: ctx.marcas.get(String(p.CodProdutosMarcas ?? '0')) ?? '', referencia: texto(p.Referencia),
    unidadeVenda: texto(p.UnidadeVenda).toUpperCase(), unidadeCompra: texto(p.UnidadeCompra).toUpperCase(),
    pesoBruto: numero(p.PesoBruto), pesoLiquido: numero(p.PesoLiquido), largura: numero(p.Largura), altura: numero(p.Altura), comprimento: numero(p.Comprimento),
    permiteVendaFracionada: verdade(p.PermiteVendaFracionada),
    ncm: ncm.length === 8 ? ncm : '', cest: cest.length === 7 && !/^0+$/.test(cest) ? cest : '', origem: String(p.Origem ?? '0') || '0',
    observacoes: [texto(p.Observacoes), textoDoHtml(p.Texto)].filter(Boolean).join('\n'),
    ativo: p.Ativo !== false && grupo !== GRUPO_ESTOQUE_INATIVO && descricao.toUpperCase() !== 'COD DISPONIVEL',
    dataCadastro: String(p.DataCadastro ?? '').slice(0, 10), custoCotacao: numero(p.CustoCotacaoLiquido), precoVenda: numero(preco?.Preco),
    icms: ctx.icms.map((i) => ({
      empresa: ['0', ''].includes(String(i.CodEmpresas ?? '0')) ? '' : String(i.CodEmpresas), uf: texto(i.UF), cst: texto(i.CST), csosn: texto(i.CSOSN),
      base: numero(i.Base), aliquota: numero(i.Aliquota), mva: numero(i.MVA),
    })).sort((a, b) => a.empresa.localeCompare(b.empresa) || a.uf.localeCompare(b.uf)),
    fornecedores: [...new Set(ctx.fornecedores.map((f) => String(f.CodClientes)).filter((c) => c && c !== '0'))].sort((a, b) => Number(a) - Number(b)),
    codigosFornecedor: ctx.associar.map((a) => ({
      fornecedor: String(a.CodClientes ?? ''), codigo: texto(a.CodProdutosAssociar), multiplicador: numero(a.Multiplicador), divisor: numero(a.Divisor),
      codigoBarras: texto(a.CodigoBarras),
    })).filter((a) => a.fornecedor && a.codigo),
    estoques: estoquesDe(ctx.estoque ?? []),
    formulacoes: formulacoesDe(ctx.formulacoes ?? [], ctx.itensPorFormulacao ?? new Map()),
  };
  const servico = servicoDe(p);
  if (servico) produto.servico = servico;
  return produto;
}

/** O produto entra, por algum caminho, nos próprios componentes (a Function erpProdutoGravar faz a mesma conferência). */
export function formaCiclo(produto: string, componentesDe: Map<string, string[]>): boolean {
  const vistos = new Set<string>();
  const pilha = [...(componentesDe.get(produto) ?? [])];
  while (pilha.length) {
    const c = pilha.pop()!;
    if (c === produto) return true;
    if (vistos.has(c)) continue;
    vistos.add(c);
    pilha.push(...(componentesDe.get(c) ?? []));
  }
  return false;
}

/** A entrada do produto no índice compacto (a Function erpProdutoGravar monta a mesma). */
export const entradaIndiceProduto = (p: ProdutoErp): EntradaIndiceProduto => ({
  codigo: p.codigo, descricao: p.descricao, reduzida: p.descricaoReduzida, referencia: p.referencia, ncm: p.ncm, unidade: p.unidadeVenda,
  grupo: p.grupo, marca: p.marca, tipo: p.tipo, ativo: p.ativo, custo: p.custoCotacao, preco: p.precoVenda, estoque: estoqueProprio(p.estoques),
});

/**
 * 360-produtos (e filhas) → os documentos do ERP, pelo caminho: erp-produtos/{codigo}, erp-indices/produtos-0..3 ({ itens }, em ordem
 * do código), erp-indices/formulacoes ({ itens: [{ produto, componentes }] }, só os produtos com formulação) e erp-contadores/produtos ({ proximaBase }: a base seguinte à maior entre os códigos com dígito verificador).
 */
export function produtosDoElevor(f: FontesProdutos): Record<string, Record<string, unknown>> {
  const ctx = { marcas: mapaDeMarcas(f.marcas), raiz: raizes(f.grupos) };
  const icms = porProduto(f.icms), fornecedores = porProduto(f.fornecedores), associar = porProduto(f.associar), precos = porProduto(f.precos);
  const estoque = porProduto(f.estoque), formulacoes = porProduto(f.formulacoes);
  const itensPorFormulacao = new Map<string, Linha[]>();
  for (const i of f.componentes) itensPorFormulacao.set(String(i.CodProdutosFormulacoes), [...(itensPorFormulacao.get(String(i.CodProdutosFormulacoes)) ?? []), i]);
  const codigos = new Set<string>();
  const produtos = f.produtos.map((p) => {
    const c = String(p.Cod ?? '');
    if (!/^\d+$/.test(c)) throw new Error(`Produtos: Cod inválido (${c}).`);
    if (codigos.has(c)) throw new Error(`Produtos: Cod repetido (${c}).`);
    codigos.add(c);
    if (!ctx.raiz.has(String(p.CodProdutosGrupos))) throw new Error(`Produtos: ${c} no grupo ${p.CodProdutosGrupos}, que não existe.`);
    return produtoDoElevor(p, {
      ...ctx, icms: icms.get(c) ?? [], fornecedores: fornecedores.get(c) ?? [], associar: associar.get(c) ?? [], precos: precos.get(c) ?? [],
      estoque: estoque.get(c) ?? [], formulacoes: formulacoes.get(c) ?? [], itensPorFormulacao,
    });
  }).sort((a, b) => Number(a.codigo) - Number(b.codigo));
  const docs: Record<string, Record<string, unknown>> = {};
  for (const p of produtos) docs[`erp-produtos/${p.codigo}`] = p;
  for (let n = 0; n < PARTES_INDICE_PRODUTOS; n++) docs[`erp-indices/produtos-${n}`] = { itens: [] as EntradaIndiceProduto[] };
  for (const p of produtos) (docs[`erp-indices/${parteDoIndice(p.codigo)}`].itens as EntradaIndiceProduto[]).push(entradaIndiceProduto(p));
  // Os componentes das formulações têm de existir, e nenhuma fórmula pode usar o próprio produto (nem por outra fórmula).
  const componentesDe = new Map(produtos.filter((p) => p.formulacoes.length)
    .map((p) => [p.codigo, [...new Set(p.formulacoes.flatMap((x) => x.itens.map((i) => i.componente)))].sort((a, b) => Number(a) - Number(b))]));
  for (const [produto, componentes] of componentesDe) {
    for (const c of componentes) if (!codigos.has(c)) throw new Error(`Produtos: a formulação de ${produto} usa o componente ${c}, que não existe.`);
    if (formaCiclo(produto, componentesDe)) throw new Error(`Produtos: a formulação de ${produto} usa o próprio produto.`);
  }
  docs['erp-indices/formulacoes'] = { itens: [...componentesDe].map(([produto, componentes]): EntradaFormulacoes => ({ produto, componentes })) };
  docs['erp-contadores/produtos'] = { proximaBase: Math.max(0, ...produtos.filter((p) => codigoComDigito(p.codigo)).map((p) => Number(p.codigo.slice(0, -1)))) + 1 };
  return docs;
}

/* Limpeza das coleções 360-* para as erp-* (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"):
 * cada cadastro tem a sua conversão, decidida na ficha de limpeza aprovada pelo responsável. Funções puras: o limpar.ts lê as 360-*,
 * chama a conversão e grava. Roda de novo na puxada real (a mesma conversão sobre a extração nova), então nada aqui é manual. */
import type { Linha } from './bruto360';

export type ItemUnidade = { sigla: string; descricao: string };

/** Descrições corrigidas na ficha de Unidades (aprovada em 2026-12-07), pela sigla; as demais ficam como vieram do Elevor. */
export const DESCRICOES_UNIDADES: Record<string, string> = {
  PC: 'PEÇA', MT: 'METRO', KG: 'QUILOGRAMA', CM2: 'CENTÍMETRO QUADRADO',
};

/**
 * 360-produtos-unidades → erp-catalogos/unidades: a lista { sigla, descricao } ordenada pela sigla. Fica a Sigla (a chave: os
 * produtos guardam a sigla em UnidadeVenda e UnidadeCompra) e a Descricao (com as correções acima); o Cod do Elevor sai.
 */
export function unidadesDoElevor(linhas: Linha[]): ItemUnidade[] {
  const itens = linhas.map((l) => {
    const sigla = String(l.Sigla ?? '').trim().toUpperCase();
    return { sigla, descricao: DESCRICOES_UNIDADES[sigla] ?? String(l.Descricao ?? '').trim().toUpperCase() };
  });
  const semSigla = itens.filter((i) => !i.sigla).length;
  if (semSigla) throw new Error(`Unidades: ${semSigla} linha(s) sem Sigla.`);
  const repetidas = itens.map((i) => i.sigla).filter((s, n, todas) => todas.indexOf(s) !== n);
  if (repetidas.length) throw new Error(`Unidades: sigla repetida (${[...new Set(repetidas)].join(', ')}).`);
  return itens.sort((a, b) => a.sigla.localeCompare(b.sigla));
}

export type ItemMarca = { descricao: string };

/**
 * Marcas unificadas na ficha de Marcas (aprovada em 2026-12-07), pelo Cod do Elevor: a que some → a que fica. A que some não entra
 * no catálogo; os produtos dela passam para a que fica (na limpeza de Produtos, pelo mapaDeMarcas).
 */
export const MARCAS_UNIFICADAS: Record<string, string> = {
  17: '25', // TRAMONTINI → TRAMONTINA
  123: '237', // BEWANGER → BERWANGER
  178: '42', // NOBRE → NOBRE TINTAS
  18: '170', // TURBO → TURBO FILTROS
  297: '230', // MULTI → MULT
};

const nomeMarca = (l: Linha) => String(l.Descricao ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

/**
 * Cod do Elevor → nome da marca, já com as unificações (o produto guarda o nome, decisão de 2026-12-07). O código 0 ou vazio do
 * produto é "sem marca" e não está no mapa.
 */
export function mapaDeMarcas(linhas: Linha[]): Map<string, string> {
  const porCod = new Map(linhas.map((l) => [String(l.Cod), nomeMarca(l)]));
  for (const [some, fica] of Object.entries(MARCAS_UNIFICADAS)) {
    if (!porCod.has(some) || !porCod.has(fica)) throw new Error(`Marcas: unificação ${some} → ${fica} sem uma das marcas.`);
  }
  return new Map([...porCod].map(([cod, nome]) => [cod, MARCAS_UNIFICADAS[cod] ? porCod.get(MARCAS_UNIFICADAS[cod])! : nome]));
}

/**
 * 360-produtos-marcas → erp-catalogos/marcas: só os nomes, em maiúsculas e em ordem, sem as unificadas. O nome é a chave (os
 * produtos guardam o nome); o Cod e o CodigoMagaZord (vazio em todas) do Elevor saem.
 */
export function marcasDoElevor(linhas: Linha[]): ItemMarca[] {
  mapaDeMarcas(linhas);
  const nomes = linhas.filter((l) => !MARCAS_UNIFICADAS[String(l.Cod)]).map(nomeMarca);
  if (nomes.some((n) => !n)) throw new Error('Marcas: marca sem nome.');
  const repetidas = nomes.filter((n, i) => nomes.indexOf(n) !== i);
  if (repetidas.length) throw new Error(`Marcas: nome repetido (${[...new Set(repetidas)].join(', ')}).`);
  return nomes.sort((a, b) => a.localeCompare(b, 'pt-BR')).map((descricao) => ({ descricao }));
}

/** Os cadastros com limpeza pronta: a coleção 360-* de origem, o documento de destino e a conversão. */
export const LIMPEZAS = {
  unidades: { origem: '360-produtos-unidades', destino: 'erp-catalogos/unidades', converter: (linhas: Linha[]) => ({ itens: unidadesDoElevor(linhas) }) },
  marcas: { origem: '360-produtos-marcas', destino: 'erp-catalogos/marcas', converter: (linhas: Linha[]) => ({ itens: marcasDoElevor(linhas) }) },
} as const;

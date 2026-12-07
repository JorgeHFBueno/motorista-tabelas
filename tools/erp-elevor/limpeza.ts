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

/** Os cadastros com limpeza pronta: a coleção 360-* de origem, o documento de destino e a conversão. */
export const LIMPEZAS = {
  unidades: { origem: '360-produtos-unidades', destino: 'erp-catalogos/unidades', converter: (linhas: Linha[]) => ({ itens: unidadesDoElevor(linhas) }) },
} as const;

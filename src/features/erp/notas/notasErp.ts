import { useEffect } from 'react';
import { orderBy, where } from 'firebase/firestore';
import { avisoCheio, buscarErp, buscarPorPeriodo, LIMITE_BUSCA, lerDocumentoErp, useDocumentoErp, usePesquisa } from '../leituraErp';
import type { TituloErp } from '../financeiro/titulosRegras';
import { ordenarNotas, type BuscaNotas, type CargaErp, type NotaErp } from './notasRegras';

// Leitura das notas do ERP com dados reais (erp-notas; 2026-12-23): cada nota lida é uma leitura. As regras puras ficam em
// notasRegras.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const NOTAS = 'erp-notas';
export type ResultadoNotas = { lista: NotaErp[]; aviso: string };

/** A nota pelo código do documento, acompanhada (1 leitura). */
export const useNota = (codigo: string | null) => useDocumentoErp<NotaErp>(NOTAS, codigo);

/** As notas pelos códigos (as que não existem ficam de fora). */
export async function lerNotas(codigos: string[]): Promise<Map<string, NotaErp>> {
  const lidas = await Promise.all([...new Set(codigos)].map((c) => lerDocumentoErp<NotaErp>(NOTAS, c)));
  return new Map(lidas.filter((n) => n !== null).map((n) => [n.codigo, n]));
}

/** As notas com um destes números (o número se repete entre séries, empresas e fornecedores). */
export async function buscarNotasPorNumero(numeros: string[]): Promise<ResultadoNotas> {
  const r = await Promise.all([...new Set(numeros)].map((n) => buscarErp<NotaErp>(NOTAS, [where('numero', '==', n)])));
  return { lista: ordenarNotas(r.flatMap((x) => x.lista)), aviso: avisoCheio(r.some((x) => x.cheio)) };
}

/** As notas com itens destes pedidos (códigos). */
export async function buscarNotasDosPedidos(pedidos: string[]): Promise<ResultadoNotas> {
  const r = await Promise.all([...new Set(pedidos)].map((p) => buscarErp<NotaErp>(NOTAS, [where('pedidos', 'array-contains', p)])));
  return { lista: ordenarNotas([...new Map(r.flatMap((x) => x.lista).map((n) => [n.codigo, n])).values()]), aviso: avisoCheio(r.some((x) => x.cheio)) };
}

/**
 * A pesquisa da consulta. Pela pessoa, sem índice composto com a data, vêm até 1.000 notas sem ordem; se ela tem mais que isso e há
 * período, o período é lido também, para não faltar nota dele.
 */
export async function buscarNotas(b: BuscaNotas): Promise<ResultadoNotas> {
  if (b.por === 'numero') return buscarNotasPorNumero([b.valor]);
  if (b.por === 'periodo') {
    const r = await buscarPorPeriodo<NotaErp>(NOTAS, b.campo, b.de, b.ate);
    return { lista: ordenarNotas(r.lista), aviso: avisoCheio(r.cheio) };
  }
  const r = await buscarErp<NotaErp>(NOTAS, [where(b.por, '==', b.valor)]);
  if (b.por === 'chave' || !r.cheio) return { lista: ordenarNotas(r.lista), aviso: '' };
  if (!b.de && !b.ate) return { lista: ordenarNotas(r.lista), aviso: `Esta pessoa tem mais de ${LIMITE_BUSCA.toLocaleString('pt-BR')} notas, e só parte delas apareceu; informe o período.` };
  const doPeriodo = await buscarPorPeriodo<NotaErp>(NOTAS, b.campo, b.de, b.ate);
  return { lista: ordenarNotas(doPeriodo.lista), aviso: avisoCheio(doPeriodo.cheio) };
}

/** Os títulos que a nota gerou (erp-titulos.nota), pelo vencimento. */
const lerTitulosDaNota = async (codigo: string) => (await buscarErp<TituloErp>('erp-titulos', [where('nota', '==', codigo)])).lista
  .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.sequencia - b.sequencia);
/** `situacao`: a nota que se cancela lê os títulos de novo. */
export function useTitulosDaNota(codigo: string | null, situacao = '') {
  const { resultado, carregando, erro, pesquisar } = usePesquisa(lerTitulosDaNota);
  useEffect(() => { if (codigo) pesquisar(codigo); }, [codigo, situacao, pesquisar]);
  return { titulos: resultado, carregando, erro };
}

/** As cargas com Data Saída (o Elevor quase não a preenche: 18 das 1.388 na importação), da mais antiga para a mais nova. */
export const buscarCargasComSaida = async () => (await buscarErp<CargaErp>('erp-expedicoes', [where('dataSaida', '>', ''), orderBy('dataSaida')])).lista;

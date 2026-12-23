import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection, doc, getDocFromServer, getDocsFromServer, limit, onSnapshot, orderBy, query, where, type DocumentData, type QueryConstraint,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { useIndicePessoas } from './pessoas/pessoasErp';
import type { EntradaPessoa } from './pessoas/pessoasRegras';
import { useIndiceProdutos } from './produtos/produtosErp';
import type { EntradaProduto } from './produtos/produtosRegras';

export { DIA_DOS_DADOS } from './diaDosDados';

// Leitura dos módulos Comercial, Estoques e Produção com dados reais (2026-12-23): o que as telas têm em comum. Só consulta: as Rules não
// deixam o cliente gravar, e as Functions do módulo ainda não existem. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md e
// erp-producao.md. Campo ausente no documento vale vazio, zero ou falso.

export const AVISO_REAL = 'Dados reais do Elevor (backup de 18/03/2026), só para consulta: a gravação deste módulo ainda não foi ligada.';
/** Estoques e Produção já gravam (2026-12-23). */
export const AVISO_GRAVA = 'Dados reais do Elevor (backup de 18/03/2026). Até a virada, o que for lançado aqui é teste e será substituído na puxada real.';
export const AVISO_FORMULARIO = 'Demonstração: este lançamento usa cadastros de exemplo e não grava nada. A gravação do módulo ainda não foi ligada.';
/** Quantos documentos uma pesquisa traz no máximo (cada um é uma leitura). */
export const LIMITE_BUSCA = 1000;

const mensagem = (e: unknown) => ((e as { code?: string })?.code === 'permission-denied' ? 'Sem acesso a estes dados.' : 'Não foi possível ler os dados. Tente de novo.');

/** Um documento, acompanhado (null quando não existe). */
export function useDocumentoErp<T>(colecao: string, codigo: string | null): { dado: T | null; carregando: boolean; erro: string } {
  const caminho = codigo ? `${colecao}/${codigo}` : '';
  const [estado, setEstado] = useState<{ caminho: string; dado: T | null; erro: string } | null>(null);
  useEffect(() => {
    if (!caminho) return undefined;
    return onSnapshot(doc(db, caminho), (s) => setEstado({ caminho, dado: s.exists() ? (s.data() as T) : null, erro: '' }),
      (e) => setEstado({ caminho, dado: null, erro: mensagem(e) }));
  }, [caminho]);
  const atual = caminho && estado?.caminho === caminho ? estado : null;
  return { dado: atual?.dado ?? null, carregando: Boolean(caminho) && !atual, erro: atual?.erro ?? '' };
}

const SEM_ITENS: never[] = [];
/** Os itens de um índice compacto (erp-indices/{nome}), 1 leitura, acompanhado. */
export function useIndiceErp<T>(nome: string): { itens: T[]; carregando: boolean; erro: string } {
  const { dado, carregando, erro } = useDocumentoErp<{ itens?: T[] }>('erp-indices', nome);
  return { itens: dado?.itens ?? SEM_ITENS, carregando, erro };
}

/** Os produtos (índice, 4 leituras) pelo código. */
export function useProdutosPorCodigo(): { produtos: Map<string, EntradaProduto>; carregando: boolean; erro: string } {
  const { entradas, carregando, erro } = useIndiceProdutos();
  return { produtos: useMemo(() => new Map(entradas.map((p) => [p.codigo, p])), [entradas]), carregando, erro };
}

/** As pessoas (índice, 2 leituras) pelo código. */
export function usePessoasPorCodigo(): { pessoas: Map<string, EntradaPessoa>; carregando: boolean; erro: string } {
  const { entradas, carregando, erro } = useIndicePessoas();
  return { pessoas: useMemo(() => new Map(entradas.map((p) => [p.codigo, p])), [entradas]), carregando, erro };
}

/**
 * Uma pesquisa feita ao clicar em Pesquisar: `pesquisar(f)` chama a leitura e guarda o resultado; a resposta de uma pesquisa antiga não
 * passa por cima da nova. `resultado` é null antes da primeira.
 */
export function usePesquisa<F, R>(ler: (filtro: F) => Promise<R>) {
  const [estado, setEstado] = useState<{ vez: symbol; resultado: R | null; carregando: boolean; erro: string } | null>(null);
  const pesquisar = useCallback((filtro: F) => {
    const vez = Symbol('pesquisa');
    setEstado((x) => ({ vez, resultado: x?.resultado ?? null, carregando: true, erro: '' }));
    ler(filtro).then((resultado) => setEstado((x) => (x?.vez === vez ? { vez, resultado, carregando: false, erro: '' } : x)),
      (e) => setEstado((x) => (x?.vez === vez ? { vez, resultado: null, carregando: false, erro: mensagem(e) } : x)));
  }, [ler]);
  return { resultado: estado?.resultado ?? null, carregando: estado?.carregando ?? false, erro: estado?.erro ?? '', pesquisar };
}

// ---------------- Leituras avulsas (ao Pesquisar ou ao Gerar um relatório), sempre do servidor

/** Os documentos de uma consulta; `cheio` avisa que parou no limite. */
export async function buscarErp<T = DocumentData>(colecao: string, restricoes: QueryConstraint[], maximo = LIMITE_BUSCA): Promise<{ lista: T[]; cheio: boolean }> {
  const lista = (await getDocsFromServer(query(collection(db, colecao), ...restricoes, limit(maximo)))).docs.map((d) => d.data() as T);
  return { lista, cheio: lista.length >= maximo };
}

/** Os documentos em que `campo` (data AAAA-MM-DD) cai no período, do mais novo para o mais antigo. */
export const buscarPorPeriodo = <T>(colecao: string, campo: string, de: string, ate: string, maximo = LIMITE_BUSCA) =>
  buscarErp<T>(colecao, [...(de ? [where(campo, '>=', de)] : []), ...(ate ? [where(campo, '<=', ate)] : []), orderBy(campo, 'desc')], maximo);

export async function lerDocumentoErp<T>(colecao: string, codigo: string): Promise<T | null> {
  const s = await getDocFromServer(doc(db, colecao, codigo));
  return s.exists() ? (s.data() as T) : null;
}

/** Os itens de vários índices ou catálogos, de uma vez (para os relatórios). */
export async function lerItens<T>(colecao: 'erp-indices' | 'erp-catalogos', nomes: string[]): Promise<T[]> {
  const docs = await Promise.all(nomes.map((n) => lerDocumentoErp<{ itens?: T[] }>(colecao, n)));
  return docs.flatMap((d) => d?.itens ?? []);
}

export const avisoCheio = (cheio: boolean, maximo = LIMITE_BUSCA) => (cheio ? `A pesquisa parou em ${maximo.toLocaleString('pt-BR')} registros; diminua o período ou use mais filtros.` : '');

// ---------------- Posição de estoque (erp-indices/estoque-0..3)

export const PARTES_INDICE_ESTOQUE = 4;
/**
 * O saldo de uma chave (produto + empresa + tipo de estoque + cliente dono, nos tipos 2 e 3), copiado de erp-produtos.estoques. Só as
 * linhas com saldo, mínimo ou máximo; produto sem linha tem saldo zero.
 */
export type EntradaEstoque = {
  produto: string; empresa: string; tipo: string; cliente: string; saldo: number; custo: number; custoMedio: number; minimo: number; maximo: number;
  ultimaEntrada: string; ultimaSaida: string; ultimaCompra: string;
};
const NOMES_ESTOQUE = Array.from({ length: PARTES_INDICE_ESTOQUE }, (_, n) => `estoque-${n}`);
/** A posição inteira (4 leituras). */
export const lerPosicaoEstoque = () => lerItens<EntradaEstoque>('erp-indices', NOMES_ESTOQUE);
/** A posição inteira, acompanhada (4 leituras). */
export function usePosicaoEstoque(): { posicao: EntradaEstoque[]; carregando: boolean; erro: string } {
  const [partes, setPartes] = useState<Record<string, EntradaEstoque[]>>({});
  const [erro, setErro] = useState('');
  useEffect(() => {
    const parar = NOMES_ESTOQUE.map((n) => onSnapshot(doc(db, 'erp-indices', n), (s) => setPartes((p) => ({ ...p, [n]: (s.get('itens') as EntradaEstoque[] | undefined) ?? [] })),
      (e) => setErro(mensagem(e))));
    return () => parar.forEach((f) => f());
  }, []);
  const carregando = !erro && Object.keys(partes).length < PARTES_INDICE_ESTOQUE;
  return { posicao: useMemo(() => (carregando ? SEM_ITENS : Object.values(partes).flat()), [carregando, partes]), carregando, erro };
}

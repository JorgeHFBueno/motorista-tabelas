import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { caminhosDosGrupos } from '../cadastros/definicoesCadastros';
import { PARTES_INDICE, type CatalogosProduto, type EntradaFormulacoes, type EntradaProduto, type ProdutoErp } from './produtosRegras';

// Produtos do ERP com dados reais (2026-12-07; The Manuscript, 01_FIRESTORE/COLECOES/erp-produtos.md): a consulta de /erp/produtos
// lê só o índice compacto (erp-indices/produtos-0..3, 4 leituras) e filtra no navegador; a ficha lê o produto (1 leitura) e grava
// pela Function erpProdutoGravar (as Rules não deixam o cliente gravar). Aqui ficam os hooks e a gravação; as regras puras ficam
// em produtosRegras.ts.

// ---------------- Leitura (índice, produto e catálogos)

/** O índice inteiro (as 4 partes, acompanhadas: o que outra pessoa grava aparece sozinho). */
export function useIndiceProdutos(): { entradas: EntradaProduto[]; carregando: boolean; erro: string } {
  const [partes, setPartes] = useState<Record<number, EntradaProduto[]>>({});
  const [erro, setErro] = useState('');
  useEffect(() => {
    const parar = Array.from({ length: PARTES_INDICE }, (_, n) => onSnapshot(doc(db, 'erp-indices', `produtos-${n}`), (snap) => {
      const itens = snap.get('itens');
      setPartes((p) => ({ ...p, [n]: Array.isArray(itens) ? (itens as EntradaProduto[]) : [] }));
    }, (e) => setErro(e.code === 'permission-denied' ? 'Sem acesso aos produtos.' : 'Não foi possível ler os produtos.')));
    return () => parar.forEach((f) => f());
  }, []);
  const carregando = !erro && Object.keys(partes).length < PARTES_INDICE;
  return { entradas: carregando ? [] : Object.values(partes).flat(), carregando, erro };
}

/** O índice das formulações (1 leitura): o filtro Componente da consulta e o "usado em" da ficha. */
export function useIndiceFormulacoes(ligado = true): { formulacoes: EntradaFormulacoes[]; carregando: boolean } {
  const [formulacoes, setFormulacoes] = useState<EntradaFormulacoes[] | null>(null);
  useEffect(() => {
    if (!ligado) return undefined;
    return onSnapshot(doc(db, 'erp-indices', 'formulacoes'), (snap) => {
      const itens = snap.get('itens');
      setFormulacoes(Array.isArray(itens) ? (itens as EntradaFormulacoes[]) : []);
    }, () => setFormulacoes([]));
  }, [ligado]);
  return { formulacoes: formulacoes ?? [], carregando: ligado && formulacoes === null };
}

/** Um produto (null no novo). */
export function useProdutoErp(codigo: string | null): { produto: ProdutoErp | null; carregando: boolean; erro: string } {
  const [estado, setEstado] = useState<{ codigo: string; produto: ProdutoErp | null; erro: string } | null>(null);
  useEffect(() => {
    if (!codigo) return undefined;
    return onSnapshot(doc(db, 'erp-produtos', codigo), (snap) => setEstado({ codigo, produto: snap.exists() ? (snap.data() as ProdutoErp) : null, erro: '' }),
      (e) => setEstado({ codigo, produto: null, erro: e.code === 'permission-denied' ? 'Sem acesso aos produtos.' : 'Não foi possível ler o produto.' }));
  }, [codigo]);
  if (!codigo) return { produto: null, carregando: false, erro: '' };
  const atual = estado?.codigo === codigo ? estado : null;
  return { produto: atual?.produto ?? null, carregando: !atual, erro: atual?.erro ?? '' };
}


/** Grupos (com o caminho na árvore), marcas e unidades, para os filtros e a ficha. */
export function useCatalogosProduto(): { catalogos: CatalogosProduto; carregando: boolean; erro: string } {
  const grupos = useItensCatalogo('grupos-produtos');
  const marcas = useItensCatalogo('marcas');
  const unidades = useItensCatalogo('unidades');
  return {
    catalogos: {
      grupos: grupos.itens, marcas: marcas.itens.map((m) => m.descricao), unidades: unidades.itens, caminhos: caminhosDosGrupos(grupos.itens),
    },
    carregando: grupos.carregando || marcas.carregando || unidades.carregando,
    erro: grupos.erro || marcas.erro || unidades.erro,
  };
}

export async function gravarProduto(codigo: string | null, produto: Record<string, unknown>): Promise<string> {
  const r = await httpsCallable<{ codigo: string | null; produto: Record<string, unknown> }, { codigo: string }>(functions, 'erpProdutoGravar')({ codigo, produto });
  return r.data.codigo;
}

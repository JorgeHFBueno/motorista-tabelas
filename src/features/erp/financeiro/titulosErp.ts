import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where, type QueryConstraint } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import '../cadastros/catalogosErp';
import { linhaDoTitulo, type LinhaTitulo, type TituloErp } from './titulosRegras';

// Títulos do ERP com dados reais (Módulo 2 — Financeiro, parte 1, 2026-12-10): a leitura de erp-titulos e a gravação pelas Functions
// erpTituloGravar, erpTituloCancelar e erpTituloExcluir. As regras puras ficam em titulosRegras.ts. The Manuscript,
// 01_FIRESTORE/COLECOES/erp-titulos.md.

/**
 * Escolha E (aprovada pelo responsável, à espera do financeiro): de onde vêm os títulos em aberto. 'indice' lê a lista pronta
 * (erp-indices/titulos-abertos-P e -R, 2 leituras); 'consulta' lê os títulos abertos um a um (situacaoFinanceira aberto ou parcial,
 * uma leitura por título). Trocar aqui não muda nenhum dado; com 'consulta', a Function pode deixar de manter a lista.
 */
export const FONTE_ABERTOS: 'indice' | 'consulta' = 'indice';

type Estado<T> = { chave: string; dados: T; erro: string };
const erroLeitura = (e: { code?: string }) => (e.code === 'permission-denied' ? 'Sem acesso aos títulos.' : 'Não foi possível ler os títulos.');

/** Os títulos em aberto (a pagar, a receber ou os dois), acompanhados, pela fonte escolhida. */
export function useTitulosAbertos(tipos: Array<'P' | 'R'>): { linhas: LinhaTitulo[]; carregando: boolean; erro: string } {
  const chave = tipos.join('');
  const [estado, setEstado] = useState<Estado<Record<string, LinhaTitulo[]>> | null>(null);
  useEffect(() => {
    const lidos: Record<string, LinhaTitulo[]> = {};
    const lista = chave.split('') as Array<'P' | 'R'>;
    const paradas = lista.map((tipo) => {
      const pronto = (linhas: LinhaTitulo[]) => { lidos[tipo] = linhas; setEstado({ chave, dados: { ...lidos }, erro: '' }); };
      const falhou = (e: { code?: string }) => setEstado({ chave, dados: {}, erro: erroLeitura(e) });
      if (FONTE_ABERTOS === 'indice') {
        return onSnapshot(doc(db, 'erp-indices', `titulos-abertos-${tipo}`), (s) => {
          const itens = s.get('itens');
          pronto((Array.isArray(itens) ? itens : []).map((i: Omit<LinhaTitulo, 'tipo'>) => ({ ...i, tipo })));
        }, falhou);
      }
      return onSnapshot(query(collection(db, 'erp-titulos'), where('tipo', '==', tipo), where('situacaoFinanceira', 'in', ['aberto', 'parcial']), orderBy('vencimento')),
        (s) => pronto(s.docs.map((d) => linhaDoTitulo(d.data() as TituloErp))), falhou);
    });
    return () => paradas.forEach((p) => p());
  }, [chave]);
  const atual = estado?.chave === chave ? estado : null;
  const completo = Boolean(atual && (atual.erro || tipos.every((t) => t in atual.dados)));
  const linhas = useMemo(() => (chave.split('') as Array<'P' | 'R'>).flatMap((t) => atual?.dados[t] ?? []), [chave, atual]);
  return { linhas, carregando: !completo, erro: atual?.erro ?? '' };
}

/** A busca da consulta "Geral": os títulos de um período (por emissão ou vencimento) ou de uma pessoa (no máximo 1.000). */
export async function buscarTitulos(tipos: Array<'P' | 'R'>, busca: { campo: 'emissao' | 'vencimento' | 'pessoa'; de: string; ate: string; pessoa: string }):
  Promise<LinhaTitulo[]> {
  const consultas = busca.campo === 'pessoa'
    ? [[where('pessoa', '==', busca.pessoa), orderBy('vencimento'), limit(1000)] as QueryConstraint[]]
    : tipos.map((tipo) => [where('tipo', '==', tipo), where(busca.campo, '>=', busca.de), where(busca.campo, '<=', busca.ate), orderBy(busca.campo), limit(1000)]);
  const resultados = await Promise.all(consultas.map((c) => getDocs(query(collection(db, 'erp-titulos'), ...c))));
  return resultados.flatMap((r) => r.docs.map((d) => linhaDoTitulo(d.data() as TituloErp)));
}

/** Um título (null quando não existe), acompanhado. */
export function useTitulo(codigo: string | null): { titulo: TituloErp | null; carregando: boolean; erro: string } {
  const [estado, setEstado] = useState<Estado<TituloErp | null> | null>(null);
  useEffect(() => {
    if (!codigo) return undefined;
    return onSnapshot(doc(db, 'erp-titulos', codigo), (s) => setEstado({ chave: codigo, dados: s.exists() ? (s.data() as TituloErp) : null, erro: '' }),
      (e) => setEstado({ chave: codigo, dados: null, erro: erroLeitura(e) }));
  }, [codigo]);
  if (!codigo) return { titulo: null, carregando: false, erro: '' };
  const atual = estado?.chave === codigo ? estado : null;
  return { titulo: atual?.dados ?? null, carregando: !atual, erro: atual?.erro ?? '' };
}

/** As parcelas do mesmo documento (o mesmo grupo), na ordem da sequência. */
export function useParcelas(grupo: string | null, parcelas: number): TituloErp[] {
  const [estado, setEstado] = useState<Estado<TituloErp[]> | null>(null);
  useEffect(() => {
    if (!grupo || parcelas < 2) return undefined;
    return onSnapshot(query(collection(db, 'erp-titulos'), where('grupo', '==', grupo)),
      (s) => setEstado({ chave: grupo, dados: s.docs.map((d) => d.data() as TituloErp).sort((a, b) => a.sequencia - b.sequencia), erro: '' }),
      () => setEstado({ chave: grupo, dados: [], erro: '' }));
  }, [grupo, parcelas]);
  return estado?.chave === grupo ? estado.dados : [];
}

export async function gravarTitulo(codigo: string | null, titulo: Record<string, unknown>): Promise<string[]> {
  const r = await httpsCallable<{ codigo: string | null; titulo: Record<string, unknown> }, { codigos: string[] }>(functions, 'erpTituloGravar')({ codigo, titulo });
  return r.data.codigos;
}
export async function cancelarTitulo(codigo: string, motivo: string): Promise<void> {
  await httpsCallable<{ codigo: string; motivo: string }, { codigo: string }>(functions, 'erpTituloCancelar')({ codigo, motivo });
}
export async function excluirTitulo(codigo: string): Promise<void> {
  await httpsCallable<{ codigo: string }, { codigo: string }>(functions, 'erpTituloExcluir')({ codigo });
}

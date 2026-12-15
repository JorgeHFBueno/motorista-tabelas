import { useEffect, useState } from 'react';
import { doc, onSnapshot, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import '../cadastros/catalogosErp';
import type { LinhaOrcado } from './orcamentoRegras';

// Orçamento Financeiro com dados reais (2026-12-15): a leitura do orçado (erp-orcamento/{ano}) e do realizado somado
// (erp-indices/realizado-{ano}) e as Functions erpOrcamentoGravar e erpOrcamentoRealizado. As regras puras ficam em orcamentoRegras.ts.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

type Estado<T> = { chave: string; dados: T; erro: string };
const erroLeitura = (e: { code?: string }) => (e.code === 'permission-denied' ? 'Sem acesso ao orçamento.' : 'Não foi possível ler o orçamento.');

/** O orçado do ano (vazio quando ainda não há), acompanhado. */
export function useOrcado(ano: number): { itens: LinhaOrcado[]; carregando: boolean; erro: string } {
  const chave = String(ano);
  const [estado, setEstado] = useState<Estado<LinhaOrcado[]> | null>(null);
  useEffect(() => onSnapshot(doc(db, 'erp-orcamento', chave), (s) => {
    const itens = s.get('itens');
    setEstado({ chave, dados: Array.isArray(itens) ? (itens as LinhaOrcado[]) : [], erro: '' });
  }, (e) => setEstado({ chave, dados: [], erro: erroLeitura(e) })), [chave]);
  const atual = estado?.chave === chave ? estado : null;
  return { itens: atual?.dados ?? [], carregando: !atual, erro: atual?.erro ?? '' };
}

export type Realizado = { valores: Record<string, number>; movimentos: number; calculadoEm: Date | null };
/** O realizado somado do ano: null enquanto lê, `existe: false` quando ainda não foi somado. */
export function useRealizado(ano: number): { realizado: Realizado | null; existe: boolean; carregando: boolean; erro: string } {
  const chave = String(ano);
  const [estado, setEstado] = useState<Estado<Realizado | null> | null>(null);
  useEffect(() => onSnapshot(doc(db, 'erp-indices', `realizado-${chave}`), (s) => {
    const em = s.get('calculadoEm') as Timestamp | null | undefined;
    setEstado({ chave, erro: '', dados: s.exists() ? { valores: (s.get('valores') ?? {}) as Record<string, number>, movimentos: Number(s.get('movimentos') ?? 0), calculadoEm: em?.toDate?.() ?? null } : null });
  }, (e) => setEstado({ chave, dados: null, erro: erroLeitura(e) })), [chave]);
  const atual = estado?.chave === chave ? estado : null;
  return { realizado: atual?.dados ?? null, existe: Boolean(atual?.dados), carregando: !atual, erro: atual?.erro ?? '' };
}

export async function gravarOrcamento(pedido: { ano: number; empresa: string; centro: string; valores: Array<{ plano: string; mes: number; valor: number }> }) {
  return (await httpsCallable<typeof pedido, { gravados: number; apagados: number }>(functions, 'erpOrcamentoGravar')(pedido)).data;
}
/** Soma de novo o realizado do ano (cerca de 8 mil leituras num ano inteiro) e grava em erp-indices/realizado-{ano}. */
export async function somarRealizado(ano: number) {
  return (await httpsCallable<{ ano: number }, { movimentos: number; chaves: number }>(functions, 'erpOrcamentoRealizado')({ ano })).data;
}

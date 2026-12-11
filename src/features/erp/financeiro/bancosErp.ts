import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import type { MovimentoErp, Saldos } from './bancosRegras';

// Bancos/Caixa do ERP com dados reais (Módulo 2 — Financeiro, parte 3, 2026-12-11): a leitura de erp-movimentos e erp-saldos e a
// gravação pelas Functions erpMovimentoGravar e erpMovimentoExcluir. As regras puras ficam em bancosRegras.ts. The Manuscript,
// 01_FIRESTORE/COLECOES/erp-movimentos.md.

/** Os movimentos do período: de uma conta (índice conta + data, até 5.000) ou de todas (até 3 meses, até 3.000). */
export async function buscarMovimentos(busca: { conta: string; de: string; ate: string }): Promise<MovimentoErp[]> {
  const filtros = busca.conta
    ? [where('conta', '==', busca.conta), where('data', '>=', busca.de), where('data', '<=', busca.ate), orderBy('data'), limit(5000)]
    : [where('data', '>=', busca.de), where('data', '<=', busca.ate), orderBy('data'), limit(3000)];
  return (await getDocs(query(collection(db, 'erp-movimentos'), ...filtros))).docs.map((d) => d.data() as MovimentoErp);
}
/** Os saldos de fim de mês da conta (vazio quando ainda não tem movimento). */
export async function lerSaldos(conta: string): Promise<Saldos> {
  const meses = (await getDoc(doc(db, 'erp-saldos', conta))).get('meses');
  return meses && typeof meses === 'object' ? (meses as Saldos) : {};
}
/** Os saldos de todas as contas, acompanhados (um documento por conta). */
export function useSaldosContas(): { saldos: Record<string, Saldos>; carregando: boolean; erro: string } {
  const [estado, setEstado] = useState<{ saldos: Record<string, Saldos>; erro: string } | null>(null);
  useEffect(() => onSnapshot(collection(db, 'erp-saldos'),
    (s) => setEstado({ saldos: Object.fromEntries(s.docs.map((d) => [d.id, (d.get('meses') ?? {}) as Saldos])), erro: '' }),
    () => setEstado({ saldos: {}, erro: 'Não foi possível ler os saldos.' })), []);
  return { saldos: estado?.saldos ?? {}, carregando: !estado, erro: estado?.erro ?? '' };
}
export async function gravarMovimento(pedido: Record<string, unknown>): Promise<string[]> {
  return (await httpsCallable<Record<string, unknown>, { codigos: string[] }>(functions, 'erpMovimentoGravar')(pedido)).data.codigos;
}
export async function excluirMovimento(codigo: string): Promise<string[]> {
  return (await httpsCallable<{ codigo: string }, { codigos: string[] }>(functions, 'erpMovimentoExcluir')({ codigo })).data.codigos;
}

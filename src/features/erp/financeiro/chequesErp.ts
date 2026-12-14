import { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import type { ChequeErp } from './chequesRegras';
import type { TituloErp } from './titulosRegras';

// Cheques e adiantamentos do ERP com dados reais (Módulo 2 — Financeiro, parte 5, 2026-12-11): a leitura de erp-cheques e dos títulos
// de adiantamento (erp-titulos pela situação) e as Functions erpChequeGravar, erpChequeStatus e erpChequeExcluir. As regras puras ficam
// em chequesRegras.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

type Estado<T> = { chave: string; dados: T; erro: string };
const erroLeitura = (e: { code?: string }) => (e.code === 'permission-denied' ? 'Sem acesso aos cheques.' : 'Não foi possível ler os cheques.');

/** Os cheques (até 2.000, pelo vencimento, o mais novo primeiro), acompanhados. O Elevor tem 262. */
export function useCheques(): { cheques: ChequeErp[]; carregando: boolean; erro: string } {
  const [estado, setEstado] = useState<Estado<ChequeErp[]> | null>(null);
  useEffect(() => onSnapshot(query(collection(db, 'erp-cheques'), orderBy('vencimento', 'desc'), limit(2000)),
    (s) => setEstado({ chave: '', dados: s.docs.map((d) => d.data() as ChequeErp), erro: '' }),
    (e) => setEstado({ chave: '', dados: [], erro: erroLeitura(e) })), []);
  return { cheques: estado?.dados ?? [], carregando: !estado, erro: estado?.erro ?? '' };
}
/** Um cheque (null quando não existe), acompanhado. */
export function useCheque(codigo: string | null): { cheque: ChequeErp | null; carregando: boolean; erro: string } {
  const [estado, setEstado] = useState<Estado<ChequeErp | null> | null>(null);
  useEffect(() => {
    if (!codigo) return undefined;
    return onSnapshot(doc(db, 'erp-cheques', codigo), (s) => setEstado({ chave: codigo, dados: s.exists() ? (s.data() as ChequeErp) : null, erro: '' }),
      (e) => setEstado({ chave: codigo, dados: null, erro: erroLeitura(e) }));
  }, [codigo]);
  if (!codigo) return { cheque: null, carregando: false, erro: '' };
  const atual = estado?.chave === codigo ? estado : null;
  return { cheque: atual?.dados ?? null, carregando: !atual, erro: atual?.erro ?? '' };
}
/** Os títulos de adiantamento: os da situação de tipo 99 (até 3.000; o Elevor tem cerca de 400). */
export async function buscarAdiantamentos(situacoes: string[]): Promise<TituloErp[]> {
  if (!situacoes.length) return [];
  const r = await getDocs(query(collection(db, 'erp-titulos'), where('situacao', 'in', situacoes.slice(0, 10)), limit(3000)));
  return r.docs.map((d) => d.data() as TituloErp);
}
const chamar = async <T>(nome: string, dados: Record<string, unknown>) => (await httpsCallable<Record<string, unknown>, T>(functions, nome)(dados)).data;
export const gravarCheque = (codigo: string | null, cheque: Record<string, unknown>) => chamar<{ codigo: string }>('erpChequeGravar', { codigo, cheque });
export const mudarStatusCheque = (codigo: string, status: string, dados: { data: string; conta: string; observacao: string }) =>
  chamar<{ codigo: string; movimento: string }>('erpChequeStatus', { codigo, status, ...dados });
export const excluirCheque = (codigo: string) => chamar<{ codigo: string }>('erpChequeExcluir', { codigo });

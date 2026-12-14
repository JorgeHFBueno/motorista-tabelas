import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import type { LinhaExtratoErp } from './conciliacaoRegras';

// Extrato do banco e conciliação do ERP com dados reais (Módulo 2 — Financeiro, parte 4, 2026-12-11): a leitura de erp-extratos e as
// Functions erpExtratoImportar, erpConciliar, erpConciliarLancando, erpDesconciliar e erpExtratoIgnorar. As regras puras ficam em
// conciliacaoRegras.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

/** As linhas do extrato do período: de uma conta (índice conta + data, até 5.000) ou de todas (Conciliação Resumida, até 5.000). */
export async function buscarExtratos(busca: { conta: string; de: string; ate: string }): Promise<LinhaExtratoErp[]> {
  const filtros = busca.conta
    ? [where('conta', '==', busca.conta), where('data', '>=', busca.de), where('data', '<=', busca.ate), orderBy('data'), limit(5000)]
    : [where('data', '>=', busca.de), where('data', '<=', busca.ate), orderBy('data'), limit(5000)];
  return (await getDocs(query(collection(db, 'erp-extratos'), ...filtros))).docs.map((d) => d.data() as LinhaExtratoErp);
}
const chamar = async <T>(nome: string, dados: Record<string, unknown>) => (await httpsCallable<Record<string, unknown>, T>(functions, nome)(dados)).data;
export const importarExtrato = (conta: string, linhas: Array<Record<string, unknown>>) =>
  chamar<{ novas: number; existentes: number; de: string; ate: string }>('erpExtratoImportar', { conta, linhas });
export const conciliar = (extratos: string[], movimentos: string[]) => chamar<{ codigo: string }>('erpConciliar', { extratos, movimentos });
export const conciliarLancando = (extrato: string, lancamento: { plano: string; centro: string; subcentro: string; historico: string }) =>
  chamar<{ codigo: string; movimento: string }>('erpConciliarLancando', { extrato, ...lancamento });
export const desconciliar = (codigo: string) => chamar<{ codigo: string }>('erpDesconciliar', { codigo });
export const ignorarExtrato = (extrato: string, ignorar: boolean) => chamar<{ codigo: string; ignorado: boolean }>('erpExtratoIgnorar', { extrato, ignorar });

import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase';
import '../cadastros/catalogosErp';

// As gravações da ordem de produção (2026-12-23), pelas Functions de functions/erpProducao.ts. As Rules não deixam o cliente gravar.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md.

const chamar = async <E, S>(nome: string, dados: E) => (await httpsCallable<E, S>(functions, nome)(dados)).data;

export type OpNova = {
  codigo?: string; empresa: string; cliente: string; produto: string; formulacao: string; quantidade: number; status?: string; previsao: string; observacao: string;
  /** Sem eles, a Function monta a grade pela formulação. */
  componentes?: Array<{ produto: string; quantidade: number }>; pedidos: Array<{ pedido: string; item: number }>;
};
export const gravarOp = (o: OpNova) => chamar<OpNova, { codigo: string }>('erpProducaoGravar', o);
export const mudarStatusOp = (codigo: string, status: string) => chamar<object, { codigo: string; movimentos: number; custo: number | null }>('erpProducaoStatus', { codigo, status });
export const cancelarOp = (codigo: string, motivo: string) => chamar<object, { codigo: string; movimentos: number }>('erpProducaoCancelar', { codigo, motivo });
export const excluirOp = (codigo: string) => chamar<object, { codigo: string }>('erpProducaoExcluir', { codigo });

import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase';
import { orderBy, where } from 'firebase/firestore';
import '../cadastros/catalogosErp';
import { buscarErp } from '../leituraErp';
import { PRIMEIRO_DO_ERP, type MovimentoKardex } from './estoquesRegras';

// As gravações de Estoques (2026-12-23), pelas Functions de functions/erpEstoque.ts: o acerto avulso e o estorno dele, e a contagem (gravar,
// Atualizar Estoque, reabrir e excluir). As Rules não deixam o cliente gravar. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const chamar = async <E, S>(nome: string, dados: E) => (await httpsCallable<E, S>(functions, nome)(dados)).data;

export type AcertoNovo = {
  empresa: string; produto: string; tipoEstoque: string; terceiro: string; data: string; modo: 'saldo' | 'ajuste'; quantidade: number; custo?: number; motivo: string; observacao: string;
};
export const gravarAcerto = (a: AcertoNovo) => chamar<AcertoNovo, { codigo: string; saldo: number }>('erpEstoqueAcertar', a);
export const estornarAcerto = (codigo: string, motivo: string) => chamar<object, { codigo: string }>('erpEstoqueEstornar', { codigo, motivo });

export type ContagemNova = { codigo?: string; empresa: string; tipoEstoque: string; terceiro: string; data: string; itens: Array<{ produto: string; quantidade: number; data?: string }> };
export const gravarContagem = (c: ContagemNova) => chamar<ContagemNova, { codigo: string }>('erpContagemGravar', c);
export const atualizarContagem = (codigo: string) => chamar<object, { codigo: string; acertos: number }>('erpContagemAtualizar', { codigo });
export const excluirContagem = (codigo: string, reabrir = false) => chamar<object, { codigo: string; reaberta: boolean }>('erpContagemExcluir', { codigo, reabrir });

export type AcertoLancado = MovimentoKardex & { estornoDe?: string; saldoInformado?: number };
/** Os últimos acertos lançados no ERP (o estorno também é um acerto), do mais novo para o mais antigo. */
export async function ultimosAcertos(): Promise<AcertoLancado[]> {
  const { lista } = await buscarErp<AcertoLancado>('erp-kardex', [where('seq', '>=', PRIMEIRO_DO_ERP), orderBy('seq', 'desc')], 60);
  return lista.filter((m) => m.origem?.tipo === 'acerto');
}

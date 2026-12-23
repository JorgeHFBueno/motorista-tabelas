import { where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase';
import '../cadastros/catalogosErp';
import { buscarErp } from '../leituraErp';
import type { ProdutoErp } from '../produtos/produtosRegras';

// As gravações da nota (2026-12-23), pelas Functions de functions/erpNotas.ts. As Rules não deixam o cliente gravar.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const chamar = async <T extends { codigo: string }>(nome: string, dados: object) => (await httpsCallable<object, T>(functions, nome)(dados)).data;

export const gravarNota = (dados: Record<string, unknown>) => chamar('erpNotaGravar', dados);
export const cancelarNota = (codigo: string, motivo: string) => chamar<{ codigo: string; movimentos: number; titulos: number }>('erpNotaCancelar', { codigo, motivo });
/** `em` no formato AAAA-MM-DDThh:mm; vazio vale agora. */
export const confirmarEntrega = (codigo: string, em: string, recebedor: string) => chamar('erpNotaEntrega', { codigo, em, recebedor });
export const desfazerEntrega = (codigo: string) => chamar('erpNotaEntrega', { codigo, desfazer: true });

/** Os produtos com código deste fornecedor (uma leitura cada), para ligar os itens do XML. */
export const lerProdutosDoFornecedor = async (fornecedor: string) => (await buscarErp<ProdutoErp>('erp-produtos', [where('fornecedores', 'array-contains', fornecedor)])).lista;

import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase';
import '../cadastros/catalogosErp';

// As gravações do pedido (2026-12-23), pelas Functions de functions/erpPedidos.ts. As Rules não deixam o cliente gravar.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const chamar = async (nome: string, dados: object) => (await httpsCallable<object, { codigo: string }>(functions, nome)(dados)).data;

export const gravarPedido = (dados: Record<string, unknown>) => chamar('erpPedidoGravar', dados);
export const mudarStatusPedido = (codigo: string, status: string, texto: string) => chamar('erpPedidoStatus', { codigo, status, texto });
export const cancelarPedido = (codigo: string, motivo: string) => chamar('erpPedidoSituacao', { codigo, motivo });
export const reativarPedido = (codigo: string) => chamar('erpPedidoSituacao', { codigo, reativar: true });
export const excluirPedido = (codigo: string) => chamar('erpPedidoExcluir', { codigo });

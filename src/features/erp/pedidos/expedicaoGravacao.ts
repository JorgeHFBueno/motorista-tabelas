import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase';
import '../cadastros/catalogosErp';

// As gravações da expedição (2026-12-23), pelas Functions de functions/erpExpedicoes.ts. As Rules não deixam o cliente gravar.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#gravação-da-expedição.

const chamar = async (nome: string, dados: object) => (await httpsCallable<object, { codigo: string }>(functions, nome)(dados)).data;

export const gravarExpedicao = (dados: Record<string, unknown>) => chamar('erpExpedicaoGravar', dados);
export const finalizarExpedicao = (codigo: string) => chamar('erpExpedicaoSituacao', { codigo });
export const reabrirExpedicao = (codigo: string) => chamar('erpExpedicaoSituacao', { codigo, reabrir: true });
export const gravarChegada = (codigo: string, dados: { dataSaida: string; dataChegada: string; horaChegada: string }) => chamar('erpExpedicaoChegada', { codigo, ...dados });
export const excluirExpedicao = (codigo: string) => chamar('erpExpedicaoExcluir', { codigo });

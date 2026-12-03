import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase';
import type { NotasFaturamento, ResumoFaturamento } from './faturamentoCore';

// Gestão › Faturamento: as duas Functions (functions/faturamento.ts) que leem o ERP360 a cada consulta. Nada é gravado.

const resumo = httpsCallable<{ dataInicio: string; dataFim: string }, ResumoFaturamento>(functions, 'faturamentoResumo', { timeout: 60_000 });
const notas = httpsCallable<{ codEmpresa: string | null; dataInicio: string; dataFim: string }, NotasFaturamento>(functions, 'faturamentoNotas', { timeout: 60_000 });

export const consultarFaturamento = async (dataInicio: string, dataFim: string) => (await resumo({ dataInicio, dataFim })).data;
export const consultarNotas = async (codEmpresa: string | null, dataInicio: string, dataFim: string) => (await notas({ codEmpresa, dataInicio, dataFim })).data;

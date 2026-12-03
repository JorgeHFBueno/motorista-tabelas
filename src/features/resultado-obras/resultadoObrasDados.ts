import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase';
import type { NotasObra, Resultado } from './resultadoObrasCore';

// Gestão › Resultado por obra: as duas Functions (functions/resultadoObras.ts) que leem o ERP360 a cada consulta. Nada é gravado.
const painel = httpsCallable<{ dataInicio: string; dataFim: string; codEmpresa: string | null; codObra: string | null }, Resultado>(functions, 'resultadoObras', { timeout: 60_000 });
const notas = httpsCallable<{ codObra: string; conta: string; dataInicio: string; dataFim: string }, NotasObra>(functions, 'resultadoObrasNotas', { timeout: 60_000 });

export const consultarResultado = async (dataInicio: string, dataFim: string, codEmpresa: string | null, codObra: string | null) =>
  (await painel({ dataInicio, dataFim, codEmpresa, codObra })).data;
export const consultarNotasObra = async (codObra: string, conta: string, dataInicio: string, dataFim: string) =>
  (await notas({ codObra, conta, dataInicio, dataFim })).data;

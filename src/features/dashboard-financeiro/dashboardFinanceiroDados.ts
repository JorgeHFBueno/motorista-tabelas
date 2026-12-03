import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase';
import type { Dashboard, Filtros, Historico, SqlVersionado } from './dashboardFinanceiroCore';
import type { NotasObra } from '../resultado-obras/resultadoObrasCore';

// Gestão › Dashboard financeiro: as Functions (functions/dashboardFinanceiro.ts) que leem o ERP360 a cada consulta, e a
// resultadoObrasNotas para a "Origem da receita". Nada é gravado.
const painel = httpsCallable<{ dataInicio: string; dataFim: string; filtros: Filtros }, Dashboard>(functions, 'dashboardFinanceiro', { timeout: 60_000 });
const historico = httpsCallable<{ codObra: string; dataInicio: string; dataFim: string }, Historico>(functions, 'dashboardHistoricoObra', { timeout: 60_000 });
const sql = httpsCallable<{ alias: string }, SqlVersionado>(functions, 'dashboardSql', { timeout: 30_000 });
const notas = httpsCallable<{ codObra: string; conta: string; dataInicio: string; dataFim: string }, NotasObra>(functions, 'resultadoObrasNotas', { timeout: 60_000 });

export const consultarDashboard = async (dataInicio: string, dataFim: string, filtros: Filtros) => (await painel({ dataInicio, dataFim, filtros })).data;
export const consultarHistorico = async (codObra: string, dataInicio: string, dataFim: string) => (await historico({ codObra, dataInicio, dataFim })).data;
export const lerSqlVersionado = async (alias: string) => (await sql({ alias })).data;
export const consultarNotasDaObra = async (codObra: string, conta: string, dataInicio: string, dataFim: string) => (await notas({ codObra, conta, dataInicio, dataFim })).data;

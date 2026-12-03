// Dashboard financeiro da Gestão (/gestao/dashboard-financeiro; Manuscript 03_APLICACAO_WEB/23_DASHBOARD_FINANCEIRO.md): as abas
// Dashboard e Auditoria do /MKI do ledur-dashboard-financeiro, lidas do ERP360 a cada consulta, sem gravar nada.
// - dashboardFinanceiro: queries 3 (caixa), 29 (competência), 30 (impostos) e 31 (reconciliação) em paralelo; com a área dashboard
//   'editar', também o plano de contas e a auditoria da execução (quais queries rodaram, quanto levaram, quantas linhas e campos).
// - dashboardHistoricoObra: o histórico de competência de uma obra (até 1830 dias), pela query 74 (06_competencia_historico_obra).
// - dashboardSql: o SQL versionado de uma query (functions/sql/), só com 'editar'.
// As notas de receita ("Origem da receita") usam a resultadoObrasNotas, que aceita a área dashboard 'editar'.
// O log guarda quem consultou, o recorte e as contagens, nunca valores.
import { readFile } from 'node:fs/promises';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { editaArea, veArea } from './credenciais.js';
import { db } from './firebaseAdmin.js';
import { CATALOGO, ORIGENS_DOS_INDICADORES, type AliasCatalogo } from './dashboardFinanceiroCatalogo.js';
import { COBERTURA_DOS_FILTROS, DashboardErro, lerPedido, lerPedidoHistorico, montarDashboard, montarHistorico } from './dashboardFinanceiroDominio.js';
import { erpToken, queryErp } from './vehicleReport.js';

export const QUERIES = { caixa: 3, competencia: 29, impostos: 30, reconciliacao: 31 } as const;
/** 06_competencia_historico_obra.sql no ERP360 (o ID 19 do dashboard de lá é outra consulta, Dashboard_Obras). */
export const QUERY_HISTORICO_OBRA = 74;
type AliasDashboard = keyof typeof QUERIES;

const SQL_DO_ALIAS: Record<AliasCatalogo, string> = {
  caixa: '01_caixa_por_obra.sql', competencia: '02_competencia_por_obra.sql', impostos: '03_impostos_notas_servico.sql',
  reconciliacao: '04_reconciliacao_caixa.sql', notas: '05_notas_receita_por_obra.sql', historicoObra: '06_competencia_historico_obra.sql',
};
const NOTA_SQL = 'SQL versionado de referência (functions/sql/ da WEB, copiado do ledur-dashboard-financeiro). O cadastro da query no ERP360 é administrado à parte.';

type Funcionario = Record<string, unknown> | undefined;

export interface DashboardDeps {
  funcionario(uid: string): Promise<Funcionario>;
  consultar(queryId: number, parametros: Record<string, string>): Promise<unknown[]>;
  lerSql(arquivo: string): Promise<string>;
  agora(): number;
  registrar(evento: string, dados: Record<string, unknown>): void;
}

const contrato = <T>(f: () => T): T => {
  try { return f(); } catch (error) {
    if (error instanceof DashboardErro) throw new HttpsError('internal', error.message);
    throw error;
  }
};

const campos = (linhas: unknown[]) => [...new Set(linhas.flatMap((l) => (l && typeof l === 'object' ? Object.keys(l as object) : [])))].sort();

export function createDashboardService(deps: DashboardDeps) {
  async function exigir(uid: string | undefined, nivel: 'ver' | 'editar') {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const funcionario = await deps.funcionario(uid);
    if (!(nivel === 'ver' ? veArea : editaArea)(funcionario, 'dashboard')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return funcionario;
  }

  return {
    async painel(uid: string | undefined, corpo: unknown) {
      const funcionario = await exigir(uid, 'ver');
      const pedido = lerPedido(corpo);
      if (!pedido) throw new HttpsError('invalid-argument', 'Período ou filtros inválidos: datas AAAA-MM-DD, início antes do fim, até 1 ano.');
      const comContas = editaArea(funcionario, 'dashboard');
      const inicio = deps.agora();
      const executadoEm = new Date(inicio).toISOString();
      const rodar = async (alias: AliasDashboard) => {
        const t0 = deps.agora();
        const linhas = await deps.consultar(QUERIES[alias], pedido.parametros);
        return { alias, linhas, auditoria: { alias, status: 'OK', queryCode: QUERIES[alias], executedAt: new Date(t0).toISOString(), durationMs: deps.agora() - t0, rowCount: linhas.length, parameters: { ...pedido.parametros }, fields: campos(linhas), catalog: CATALOGO[alias] } };
      };
      const [caixa, competencia, impostos, reconciliacao] = await Promise.all((Object.keys(QUERIES) as AliasDashboard[]).map(rodar));
      const dados = contrato(() => montarDashboard({
        caixa: caixa.linhas, competencia: competencia.linhas, impostos: impostos.linhas, reconciliacao: reconciliacao.linhas,
        dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, filtros: pedido.filtros, comContas,
      }));
      deps.registrar('DASHBOARD_FINANCEIRO', { uid, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, filtros: pedido.filtros, linhas: dados.meta.linhas, comContas });
      if (!comContas) return { ...dados, auditoria: null };
      return {
        ...dados,
        auditoria: {
          source: 'ERP360', service: 'ConsultaDados', periodo: dados.periodo, executedAt: executadoEm, totalDurationMs: deps.agora() - inicio,
          note: NOTA_SQL, postProcessingFilters: pedido.filtros, filterCoverage: COBERTURA_DOS_FILTROS,
          queries: [caixa, competencia, impostos, reconciliacao].map((q) => q.auditoria), indicatorOrigins: ORIGENS_DOS_INDICADORES,
        },
      };
    },

    async historico(uid: string | undefined, corpo: unknown) {
      const funcionario = await exigir(uid, 'ver');
      const pedido = lerPedidoHistorico(corpo);
      if (!pedido) throw new HttpsError('invalid-argument', 'Pedido inválido: obra e período de até 1830 dias.');
      const comContas = editaArea(funcionario, 'dashboard');
      const linhas = await deps.consultar(QUERY_HISTORICO_OBRA, pedido.parametros);
      const r = contrato(() => montarHistorico({ competencia: linhas, codObra: pedido.codObra, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, comContas }));
      deps.registrar('DASHBOARD_HISTORICO_OBRA', { uid, codObra: pedido.codObra, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, linhasConsulta: linhas.length, linhasObra: r.linhas, comContas });
      return r;
    },

    async sql(uid: string | undefined, corpo: unknown) {
      await exigir(uid, 'editar');
      const alias = (corpo as { alias?: unknown } | null)?.alias;
      if (typeof alias !== 'string' || !(alias in SQL_DO_ALIAS)) throw new HttpsError('invalid-argument', 'Query desconhecida.');
      const a = alias as AliasCatalogo;
      return { alias: a, title: CATALOGO[a].title, sourceFile: CATALOGO[a].sourceFile, note: NOTA_SQL, sql: await deps.lerSql(SQL_DO_ALIAS[a]) };
    },
  };
}

const service = createDashboardService({
  async funcionario(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async consultar(queryId, parametros) {
    const token = erpToken.value();
    if (!token?.trim()) throw new HttpsError('failed-precondition', 'ERP_API_TOKEN_MISSING');
    try {
      return await queryErp(queryId, parametros, token);
    } catch (error) {
      if (error instanceof HttpsError) logger.error('dashboardFinanceiro: ERP falhou', { query: queryId, codigo: error.code, mensagem: error.message });
      throw error;
    }
  },
  // functions/sql/ vai no deploy junto com lib/ (a pasta functions inteira sobe).
  lerSql: (arquivo) => readFile(new URL(`../sql/${arquivo}`, import.meta.url), 'utf8'),
  agora: () => Date.now(),
  registrar(evento, dados) { logger.info(evento, dados); },
});

const OPCOES = { region: 'southamerica-east1', secrets: [erpToken], timeoutSeconds: 60, memory: '512MiB' as const };

export const dashboardFinanceiro = onCall(OPCOES, (request) => service.painel(request.auth?.uid, request.data));
export const dashboardHistoricoObra = onCall(OPCOES, (request) => service.historico(request.auth?.uid, request.data));
export const dashboardSql = onCall({ region: 'southamerica-east1', timeoutSeconds: 30 }, (request) => service.sql(request.auth?.uid, request.data));

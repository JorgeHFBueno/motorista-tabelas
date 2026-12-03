// Resultado por obra da Gestão (/gestao/resultado-obras; Manuscript 03_APLICACAO_WEB/22_RESULTADO_POR_OBRA.md): receita, custo
// direto, contribuição e margem de cada obra, por competência e por caixa, lidos do ERP360 a cada consulta, sem gravar nada.
// Query 3 = caixa por obra (01_caixa_por_obra.sql do ledur-dashboard-financeiro), 29 = competência por obra
// (02_competencia_por_obra.sql) e 32 = notas de receita de uma obra e conta (05_notas_receita_por_obra.sql). Área resultado: 'ver'
// recebe o painel; 'editar', também o plano de contas e as notas. As notas também servem à "Origem da receita" do Dashboard
// financeiro (área dashboard 'editar', 2026-12-03). O log guarda quem consultou e o recorte, nunca valores.
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { editaArea, veArea } from './credenciais.js';
import { db } from './firebaseAdmin.js';
import { ResultadoErro, lerPedido, lerPedidoNotas, montarResultado, notasDaObra } from './resultadoObrasDominio.js';
import { erpToken, queryErp } from './vehicleReport.js';

export const QUERY_CAIXA = 3;
export const QUERY_COMPETENCIA = 29;
export const QUERY_NOTAS = 32;

type Funcionario = Record<string, unknown> | undefined;

export interface ResultadoDeps {
  funcionario(uid: string): Promise<Funcionario>;
  consultar(queryId: number, parametros: Record<string, string>): Promise<unknown[]>;
  registrar(evento: string, dados: Record<string, unknown>): void;
}

const contrato = <T>(f: () => T): T => {
  try { return f(); } catch (error) {
    if (error instanceof ResultadoErro) throw new HttpsError('internal', error.message);
    throw error;
  }
};

export function createResultadoService(deps: ResultadoDeps) {
  async function exigir(uid: string | undefined, nivel: 'ver' | 'editar', areas: Array<'resultado' | 'dashboard'> = ['resultado']) {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const funcionario = await deps.funcionario(uid);
    if (!(nivel === 'ver' ? veArea : editaArea)(funcionario, ...areas)) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return funcionario;
  }
  return {
    /** O painel do período (até 1 ano), com o recorte de empresa e obra; plano de contas só com 'editar'. */
    async painel(uid: string | undefined, corpo: unknown) {
      const funcionario = await exigir(uid, 'ver');
      const pedido = lerPedido(corpo);
      if (!pedido) throw new HttpsError('invalid-argument', 'Período ou filtros inválidos: datas AAAA-MM-DD, início antes do fim, até 1 ano.');
      const comContas = editaArea(funcionario, 'resultado');
      const [caixa, competencia] = await Promise.all([deps.consultar(QUERY_CAIXA, pedido.parametros), deps.consultar(QUERY_COMPETENCIA, pedido.parametros)]);
      deps.registrar('RESULTADO_OBRAS', { uid, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, codEmpresa: pedido.codEmpresa, codObra: pedido.codObra, linhasCaixa: caixa.length, linhasCompetencia: competencia.length, comContas });
      return contrato(() => montarResultado({ caixa, competencia, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, codEmpresa: pedido.codEmpresa, codObra: pedido.codObra, comContas }));
    },
    /** Notas de receita de uma obra e conta (até 31 dias, 200 notas): só 'editar' em resultado ou dashboard. */
    async notas(uid: string | undefined, corpo: unknown) {
      await exigir(uid, 'editar', ['resultado', 'dashboard']);
      const pedido = lerPedidoNotas(corpo);
      if (!pedido) throw new HttpsError('invalid-argument', 'Pedido inválido: obra, conta de receita e período de até 31 dias.');
      const linhas = await deps.consultar(QUERY_NOTAS, pedido.parametros);
      const r = contrato(() => notasDaObra(linhas));
      deps.registrar('RESULTADO_OBRAS_NOTAS', { uid, codObra: pedido.codObra, conta: pedido.conta, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, linhas: r.quantidade, truncado: r.truncado });
      return { codObra: pedido.codObra, conta: pedido.conta, periodo: { inicio: pedido.dataInicio, fim: pedido.dataFim }, ...r };
    },
  };
}

const service = createResultadoService({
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
      if (error instanceof HttpsError) logger.error('resultadoObras: ERP falhou', { query: queryId, codigo: error.code, mensagem: error.message });
      throw error;
    }
  },
  registrar(evento, dados) { logger.info(evento, dados); },
});

const OPCOES = { region: 'southamerica-east1', secrets: [erpToken], timeoutSeconds: 60, memory: '512MiB' as const };

export const resultadoObras = onCall(OPCOES, (request) => service.painel(request.auth?.uid, request.data));
export const resultadoObrasNotas = onCall(OPCOES, (request) => service.notas(request.auth?.uid, request.data));

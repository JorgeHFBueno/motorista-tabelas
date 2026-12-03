// Faturamento da Gestão (/gestao/faturamento; Manuscript 03_APLICACAO_WEB/20_FATURAMENTO.md): receita bruta do grupo lida do
// ERP360 a cada consulta, sem gravar nada. Query 72 = totais (antiga 07_faturamento.sql do ledur-dashboard-financeiro),
// query 73 = nota a nota (08_faturamento_notas.sql). Área faturamento: 'ver' recebe os totais; 'editar' também os clientes e
// as notas. O log guarda quem consultou e o recorte, nunca cliente, número de nota ou valor.
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { editaArea, veArea } from './credenciais.js';
import { db } from './firebaseAdmin.js';
import { FaturamentoErro, agregarFaturamento, lerPedidoFaturamento, lerPedidoNotas, notasDoFaturamento } from './faturamentoDominio.js';
import { erpToken, queryErp } from './vehicleReport.js';

export const QUERY_FATURAMENTO = 72;
export const QUERY_FATURAMENTO_NOTAS = 73;

type Funcionario = Record<string, unknown> | undefined;

export interface FaturamentoDeps {
  funcionario(uid: string): Promise<Funcionario>;
  consultar(queryId: number, parametros: Record<string, string>): Promise<unknown[]>;
  registrar(evento: string, dados: Record<string, unknown>): void;
}

function traduzir(error: unknown): never {
  if (error instanceof FaturamentoErro) throw new HttpsError('internal', error.message);
  throw error;
}

export function createFaturamentoService(deps: FaturamentoDeps) {
  async function exigir(uid: string | undefined, nivel: 'ver' | 'editar') {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const funcionario = await deps.funcionario(uid);
    if (!(nivel === 'ver' ? veArea : editaArea)(funcionario, 'faturamento')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    return funcionario;
  }

  return {
    /** Totais do período (até 1 ano); com a área 'editar', os maiores clientes. */
    async resumo(uid: string | undefined, corpo: unknown) {
      const funcionario = await exigir(uid, 'ver');
      const pedido = lerPedidoFaturamento(corpo);
      if (!pedido) throw new HttpsError('invalid-argument', 'Período inválido: datas AAAA-MM-DD, início antes do fim, até 1 ano.');
      const comClientes = editaArea(funcionario, 'faturamento');
      const linhas = await deps.consultar(QUERY_FATURAMENTO, pedido.parametros);
      deps.registrar('FATURAMENTO', { uid, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, linhas: linhas.length, comClientes });
      try {
        return agregarFaturamento({ linhas, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, comClientes });
      } catch (error) { return traduzir(error); }
    },
    /** Nota a nota (até 31 dias, 200 notas): só a área 'editar'. */
    async notas(uid: string | undefined, corpo: unknown) {
      await exigir(uid, 'editar');
      const pedido = lerPedidoNotas(corpo);
      if (!pedido) throw new HttpsError('invalid-argument', 'Pedido inválido: empresa e período de até 31 dias.');
      const linhas = await deps.consultar(QUERY_FATURAMENTO_NOTAS, pedido.parametros);
      try {
        const resultado = notasDoFaturamento(linhas);
        deps.registrar('FATURAMENTO_NOTAS', { uid, codEmpresa: pedido.codEmpresa, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim, linhas: resultado.quantidade, truncado: resultado.truncado });
        return { codEmpresa: pedido.codEmpresa, periodo: { inicio: pedido.dataInicio, fim: pedido.dataFim }, ...resultado };
      } catch (error) { return traduzir(error); }
    },
  };
}

const service = createFaturamentoService({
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
      // O que o ERP respondeu numa falha não traz linhas de faturamento (só erro HTTP, tempo ou corpo fora do contrato).
      if (error instanceof HttpsError) logger.error('faturamento: ERP falhou', { query: queryId, codigo: error.code, mensagem: error.message });
      throw error;
    }
  },
  registrar(evento, dados) { logger.info(evento, dados); },
});

const OPCOES = { region: 'southamerica-east1', secrets: [erpToken], timeoutSeconds: 60 };

export const faturamentoResumo = onCall(OPCOES, (request) => service.resumo(request.auth?.uid, request.data));
export const faturamentoNotas = onCall(OPCOES, (request) => service.notas(request.auth?.uid, request.data));

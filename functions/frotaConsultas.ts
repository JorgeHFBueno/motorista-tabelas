// Consultas de frota do chat do Manuscript (2026-12-07): mesmo cálculo do KPI da frota (/logistica/kpi), por veículo
// e período. As contas usam datas locais: quem chama precisa estar no fuso de Brasília (o chat ajusta process.env.TZ).
import { normalizarAtividade } from './frota/atividadeNormalizer.js';
import { normalizarMovimentoCombustivel } from './frota/combustivelNormalizer.js';
import {
  consumo, placaParaErp, toAnalyticsDate, vehicleMetrics,
  type AnalyticsPeriod, type ErpAnalyticsRow, type FuelAnalyticsRecord, type MaintenanceAnalyticsRecord, type VehicleData,
} from './frota/frotaAnalytics.js';

export interface VeiculoFrota { id: string; categoria: 'PLACA' | 'EXTRA'; identificador: string; nome: string; ativo: boolean; tipo: string | null }

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const sem = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const compacto = (value: string) => sem(value).replace(/ /g, '');

/** Mesma regra de itemFrotaFromV2 (src/utils/cadastrosV2.ts): só o contrato V2 com categoria, identificador e nome. */
export function veiculoDeV2(id: string, data: Record<string, unknown>): VeiculoFrota | null {
  if (data.schemaVersion !== 2) return null;
  const identificacao = record(data.identificacao); const cadastro = record(data.cadastro);
  const categoria = identificacao.categoria;
  const identificador = typeof identificacao.identificador === 'string' ? identificacao.identificador : '';
  const nome = typeof identificacao.nome === 'string' ? identificacao.nome : '';
  if ((categoria !== 'PLACA' && categoria !== 'EXTRA') || !identificador.trim() || !nome.trim()) return null;
  return { id, categoria, identificador, nome, ativo: cadastro.ativo === true, tipo: typeof cadastro.tipoVeiculo === 'string' ? cadastro.tipoVeiculo : null };
}

/** Procura por nome, placa ou identificador, sem acento nem pontuação: iguais, depois os que começam com o texto, os que
 * o têm como palavra e, por fim, os que só o contêm; ativos antes dos inativos. */
export function buscarVeiculos(veiculos: VeiculoFrota[], texto: string, limite = 10): VeiculoFrota[] {
  const alvo = sem(texto); const alvoCompacto = compacto(texto);
  if (!alvoCompacto) return [];
  const pontos = (v: VeiculoFrota) => {
    const campos = [sem(v.nome), sem(v.identificador)]; const compactos = [compacto(v.nome), compacto(v.identificador)];
    if (compactos.includes(alvoCompacto)) return 4;
    if (campos.some((campo) => campo.startsWith(alvo))) return 3;
    if (campos.some((campo) => campo.split(' ').includes(alvo))) return 2;
    return compactos.some((campo) => campo.includes(alvoCompacto)) ? 1 : 0;
  };
  return veiculos.map((v) => ({ v, p: pontos(v) })).filter((item) => item.p > 0)
    .sort((a, b) => b.p - a.p || Number(b.v.ativo) - Number(a.v.ativo) || a.v.nome.localeCompare(b.v.nome, 'pt-BR'))
    .slice(0, limite).map((item) => item.v);
}

/** Período inteiro de dias, de 00:00 do início a 23:59:59.999 do fim (datas AAAA-MM-DD, no fuso local). */
export function periodoDeDatas(inicio: string, fim: string): AnalyticsPeriod | null {
  const dia = (texto: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto); return m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] as const : null; };
  const a = dia(inicio); const b = dia(fim);
  if (!a || !b) return null;
  const start = new Date(a[0], a[1], a[2], 0, 0, 0, 0); const end = new Date(b[0], b[1], b[2], 23, 59, 59, 999);
  if (start.getMonth() !== a[1] || end.getMonth() !== b[1] || start > end) return null;
  return { start, end };
}

/** Documentos crus do Firestore de um veículo, já com o ID. */
export interface DocumentosVeiculo { atividades: Array<{ id: string; data: Record<string, unknown> }>; combustivel: Array<{ id: string; data: Record<string, unknown> }>; manutencoes: Array<{ id: string; data: Record<string, unknown> }>; erp: Record<string, unknown> | null }

/** Monta os dados como o painel do KPI (FrotaAnalyticsPanel): só saídas de atividade, combustível e manutenções do veículo e o ERP guardado. */
export function dadosDoVeiculo(veiculo: VeiculoFrota, docs: DocumentosVeiculo): VehicleData {
  const erpLinhas = docs.erp && Array.isArray(docs.erp.linhas) ? docs.erp.linhas as ErpAnalyticsRow[] : null;
  return {
    activities: docs.atividades.map((d) => normalizarAtividade(d.data, d.id)).filter((a) => a.tipo === 'saida'),
    fuel: docs.combustivel.map((d) => normalizarMovimentoCombustivel(d.data, d.id) as unknown as FuelAnalyticsRecord)
      .filter((f) => f.isFuelOutput !== false && f.itemFrotaUid === veiculo.id),
    maintenance: docs.manutencoes.map((d) => ({ id: d.id, ...d.data }) as MaintenanceAnalyticsRecord),
    // Veículo sem placa (EXTRA) não tem ERP: conta como vazio, como no KPI.
    erp: placaParaErp(veiculo.categoria === 'PLACA' ? veiculo.identificador : undefined) ? erpLinhas : [],
  };
}

const arred = (valor: number | null, casas = 1) => (valor === null ? null : Math.round(valor * 10 ** casas) / 10 ** casas);
const dataBr = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/** Indicadores do período, no formato que o chat lê. */
export function indicadoresDoVeiculo(veiculo: VeiculoFrota, dados: VehicleData, periodo: AnalyticsPeriod, erpAtualizadoEm: unknown = null) {
  const m = vehicleMetrics(dados, periodo); const c = consumo(dados, periodo);
  const erpData = toAnalyticsDate(erpAtualizadoEm);
  return {
    veiculo: { id: veiculo.id, nome: veiculo.nome, identificador: veiculo.identificador, categoria: veiculo.categoria, ativo: veiculo.ativo },
    periodo: { inicio: dataBr(periodo.start), fim: dataBr(periodo.end) },
    viagens: m.viagens,
    kmRodado: arred(m.kmRodado, 0),
    horasTrabalhadas: arred(m.horasTrabalhadas),
    qualidadeKm: m.kmQuality === 'AVAILABLE' ? 'completo' : m.kmQuality === 'PARTIAL' ? 'parcial: há leituras fora de sequência no período, ignoradas' : 'sem leituras suficientes no período',
    leiturasIgnoradas: m.leiturasIgnoradas,
    litros: arred(c.litros), kmPorLitro: arred(c.kmPorLitro, 2), litrosPorHora: arred(c.litrosPorHora, 2),
    custos: {
      combustivel: arred(m.custoCombustivel, 2), manutencao: arred(m.custoManutencao, 2),
      erp: veiculo.categoria === 'PLACA' ? arred(m.custoErp, 2) : null,
      erpObservacao: veiculo.categoria !== 'PLACA' ? 'máquina sem placa: sem ERP' : m.custoErp === null ? 'ERP ainda não guardado para este veículo' : `ERP guardado${erpData ? ` em ${dataBr(erpData)}` : ''} (não consultado na hora)`,
      total: arred(m.custoTotal, 2), porKm: arred(m.rsKm, 2), porHora: arred(m.rsHora, 2),
    },
    regraCombustivel: 'diesel interno valorizado a R$ 5,90/L, como no KPI',
    link: `/logistica/kpi?veiculo=${encodeURIComponent(veiculo.id)}`,
  };
}

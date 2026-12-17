// Cronograma Mecânica (2026-12-17; The Manuscript, 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md#cronograma-mecânica):
// as revisões (manutencoes-v2) de um mês, uma linha por veículo, uma barra por ida ao mecânico, da data em que foi até a
// data em que voltou (aberta: até hoje). Regras puras; teste em tests/cronograma-mecanica.test.ts.
import type { RevisaoLida } from '../revisao/domain/documento';
import type { RevisaoTipo } from '../revisao/domain/listas';
import { diaDe, lerDia, type Dia } from '../revisao/domain/registro';

/** Mês `AAAA-MM`. */
export type Mes = string;

export type Barra = {
  id: string;
  inicio: Dia;
  /** Data que voltou; aberta, hoje (ou o início, se ele ainda não chegou). */
  fim: Dia;
  aberta: boolean;
  tipo: RevisaoTipo | null;
  motivo: string;
  /** Primeira e última coluna do mês (0 = dia 1), já cortadas ao mês. */
  colunaInicio: number;
  colunaFim: number;
  /** Começou antes do mês / termina depois dele. */
  vemDeAntes: boolean;
  segueDepois: boolean;
  /** Faixa dentro da linha, para barras que se sobrepõem no mesmo veículo (0 = a de cima). */
  faixa: number;
};

export type LinhaVeiculo = {
  veiculoId: string;
  identificador: string;
  nome: string;
  barras: Barra[];
  faixas: number;
  /** Dias do mês com o veículo no mecânico (sem contar duas vezes o mesmo dia). */
  diasNoMecanico: number;
};

const dois = (n: number) => String(n).padStart(2, '0');

/** Lê `AAAA-MM`; null quando não é um mês válido. */
export function lerMes(texto: unknown): Mes | null {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}$/.test(texto)) return null;
  return lerDia(`${texto}-01`) ? texto : null;
}

export const mesDe = (dia: Dia): Mes => dia.slice(0, 7);

/** O mês `delta` meses depois (negativo: antes). */
export function somarMes(mes: Mes, delta: number): Mes {
  const [ano, m] = mes.split('-').map(Number);
  const data = new Date(ano, m - 1 + delta, 1);
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}`;
}

/** Os dias do mês, `AAAA-MM-DD`. */
export function diasDoMes(mes: Mes): Dia[] {
  const [ano, m] = mes.split('-').map(Number);
  const total = new Date(ano, m, 0).getDate();
  return Array.from({ length: total }, (_, i) => `${mes}-${dois(i + 1)}`);
}

/** Domingo = 0 … sábado = 6. */
export function diaDaSemana(dia: Dia): number {
  const [ano, m, d] = dia.split('-').map(Number);
  return new Date(ano, m - 1, d).getDay();
}

const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "dezembro de 2026". */
export const tituloMes = (mes: Mes) => `${NOMES_MES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

/**
 * O período de uma revisão: começa na data que foi ao mecânico (sem ela, a data que parou; sem as duas, o dia em que foi
 * aberta) e termina na data que voltou; aberta, termina hoje. Um fim antes do início (dado errado) vira o próprio início.
 */
export function periodoDaRevisao(l: RevisaoLida, hoje: Dia): { inicio: Dia; fim: Dia; aberta: boolean } {
  const r = l.registro;
  const inicio = r.dataEntrada ?? r.dataParada ?? diaDe(r.abertaEm);
  const aberta = r.dataRetorno == null;
  const fim = r.dataRetorno ?? hoje;
  return { inicio, fim: fim < inicio ? inicio : fim, aberta };
}

/** Veículos no mecânico hoje: revisões abertas que já começaram. */
export function noMecanicoHoje(revisoes: RevisaoLida[], hoje: Dia): number {
  const ids = new Set<string>();
  for (const l of revisoes) {
    const p = periodoDaRevisao(l, hoje);
    if (p.aberta && p.inicio <= hoje) ids.add(l.registro.veiculo.id || l.registro.veiculo.identificador);
  }
  return ids.size;
}

/**
 * As linhas do mês: os veículos com alguma revisão no mês (do tipo pedido), por identificador; as barras em ordem de
 * início, em faixas quando se sobrepõem.
 */
export function linhasDoMes(revisoes: RevisaoLida[], mes: Mes, hoje: Dia, tipo: RevisaoTipo | 'todos' = 'todos'): LinhaVeiculo[] {
  const dias = diasDoMes(mes);
  const primeiro = dias[0];
  const ultimo = dias[dias.length - 1];
  const porVeiculo = new Map<string, LinhaVeiculo>();

  for (const l of revisoes) {
    const r = l.registro;
    if (tipo !== 'todos' && r.tipo !== tipo) continue;
    const { inicio, fim, aberta } = periodoDaRevisao(l, hoje);
    if (fim < primeiro || inicio > ultimo) continue;
    const chave = r.veiculo.id || r.veiculo.identificador;
    const linha = porVeiculo.get(chave) ?? { veiculoId: r.veiculo.id, identificador: r.veiculo.identificador, nome: r.veiculo.nome, barras: [], faixas: 0, diasNoMecanico: 0 };
    porVeiculo.set(chave, linha);
    linha.barras.push({
      id: r.id,
      inicio,
      fim,
      aberta,
      tipo: r.tipo,
      motivo: r.motivo.trim(),
      colunaInicio: inicio < primeiro ? 0 : dias.indexOf(inicio),
      colunaFim: fim > ultimo ? dias.length - 1 : dias.indexOf(fim),
      vemDeAntes: inicio < primeiro,
      segueDepois: fim > ultimo,
      faixa: 0,
    });
  }

  for (const linha of porVeiculo.values()) {
    linha.barras.sort((a, b) => a.colunaInicio - b.colunaInicio || a.colunaFim - b.colunaFim);
    // Cada barra vai para a primeira faixa livre (a última coluna ocupada de cada faixa fica em `fimDaFaixa`).
    const fimDaFaixa: number[] = [];
    const ocupados = new Set<number>();
    for (const b of linha.barras) {
      let f = fimDaFaixa.findIndex((fimF) => fimF < b.colunaInicio);
      if (f < 0) f = fimDaFaixa.length;
      fimDaFaixa[f] = b.colunaFim;
      b.faixa = f;
      for (let c = b.colunaInicio; c <= b.colunaFim; c++) ocupados.add(c);
    }
    linha.faixas = fimDaFaixa.length;
    linha.diasNoMecanico = ocupados.size;
  }

  return [...porVeiculo.values()].sort((a, b) => a.identificador.localeCompare(b.identificador, 'pt-BR'));
}

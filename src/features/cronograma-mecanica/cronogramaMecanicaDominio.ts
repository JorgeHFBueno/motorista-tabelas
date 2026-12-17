// Cronograma Mecânica (2026-12-17; The Manuscript, 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md#cronograma-mecânica):
// meses e o período de cada ida ao mecânico (manutencoes-v2), usados pelas tarefas (tarefasDominio.ts) e pela Lista Rápida.
// As barras por veículo da primeira versão saíram no mesmo dia, quando o cronograma passou a ser de tarefas. Regras puras;
// teste em tests/cronograma-mecanica.test.ts.
import type { RevisaoLida } from '../revisao/domain/documento';
import { diaDe, lerDia, type Dia } from '../revisao/domain/registro';

/** Mês `AAAA-MM`. */
export type Mes = string;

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
 * O período de uma manutenção: começa na data que foi ao mecânico (sem ela, a data que parou; sem as duas, o dia em que foi
 * aberta) e termina na data que voltou; aberta, termina hoje. Um fim antes do início (dado errado) vira o próprio início.
 */
export function periodoDaRevisao(l: RevisaoLida, hoje: Dia): { inicio: Dia; fim: Dia; aberta: boolean } {
  const r = l.registro;
  const inicio = r.dataEntrada ?? r.dataParada ?? diaDe(r.abertaEm);
  const aberta = r.dataRetorno == null;
  const fim = r.dataRetorno ?? hoje;
  return { inicio, fim: fim < inicio ? inicio : fim, aberta };
}

/** Veículos no mecânico hoje: manutenções abertas que já começaram. */
export function noMecanicoHoje(revisoes: RevisaoLida[], hoje: Dia): number {
  const ids = new Set<string>();
  for (const l of revisoes) {
    const p = periodoDaRevisao(l, hoje);
    if (p.aberta && p.inicio <= hoje) ids.add(l.registro.veiculo.id || l.registro.veiculo.identificador);
  }
  return ids.size;
}

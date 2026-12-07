import type { CronogramaFilters, CronogramaIndicators, MestreWorkload, ObraCronograma } from './models';
import { addDays, eachDay, intersectsRange, janelaCalendario, weekStart, type PeriodoCivil } from './temporal';
import { ehNaoTrabalhado } from './naoTrabalhados';

/**
 * Works matching the filters. With a `periodo` (by default the CronoObra calendar, `janelaCalendario`), only works
 * planned inside it; `null` does not look at the period (the section lists: a finished work stays findable).
 */
export function filterObras(obras: ObraCronograma[], filters: CronogramaFilters, periodo: PeriodoCivil | null = janelaCalendario()): ObraCronograma[] {
  const term = filters.search.trim().toLocaleLowerCase('pt-BR');
  return obras.filter((obra) => {
    // The contract name too (2026-12-07): the LOTE rows show it under the LOTE ("SINIMBU 029/2025"), and searching it found nothing.
    const text = [obra.codObra, obra.siglaObra, obra.nomeObra, obra.contratoNome, obra.local, obra.empresa, obra.mestreInicial, ...obra.mestresPlanejados.map((mestre) => mestre.nome), obra.descricao].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
    // Only works planned inside the period (until 2026-11-30 the year 2026; now the calendar, from Oct/26).
    const intersectsPeriod = !periodo ? true : !obra.inicioPlanejado || !obra.tempoPlanejado ? false : intersectsRange(obra.inicioPlanejado, obra.tempoPlanejado, periodo.inicio, periodo.dias);
    return (!term || text.includes(term)) && (!filters.status.length || filters.status.includes(obra.status)) && (!filters.empresa || obra.empresa === filters.empresa) && (!filters.mestre || obra.mestresPlanejados.some((mestre) => mestre.nome === filters.mestre)) && intersectsPeriod;
  });
}

export function allMasters(obras: ObraCronograma[], catalogMasters: string[] = []): string[] { return [...new Set([...catalogMasters, ...obras.flatMap((obra) => [obra.mestreInicial, ...obra.mestresPlanejados.map((mestre) => mestre.nome)].filter(Boolean) as string[])])].sort((a, b) => a.localeCompare(b, 'pt-BR')); }

/** The mestres' load day by day (and week by week) in `periodo`: the CronoObra calendar, or 2026 (the /testes/mki grid). */
export function buildWorkloads(obras: ObraCronograma[], periodo: PeriodoCivil = { inicio: '2026-01-01', dias: 365 }): MestreWorkload[] {
  const byMaster = new Map<string, ObraCronograma[]>();
  obras.forEach((obra) => obra.mestresPlanejados.forEach((item) => { if (item.nome && item.tempoPlanejado > 0 && !item.apoio) byMaster.set(item.nome, [...(byMaster.get(item.nome) ?? []), obra]); }));
  return [...byMaster.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([mestre, works]) => {
    const daily = eachDay(periodo.inicio, periodo.dias).map((date) => {
      // Apoio ("ajuda por fora") is only visual: it counts neither days nor conflicts.
      const naData = (obra: ObraCronograma) => obra.mestresPlanejados.filter((item) => item.nome === mestre && !item.apoio && intersectsRange(item.inicio, item.tempoPlanejado, date, 1));
      const active = [...new Map(obras.filter((obra) => naData(obra).length).map((obra) => [obra.id, obra])).values()];
      // A day NT (não trabalhado) keeps the mestre on that work but does not occupy him: no conflict.
      const working = active.filter((obra) => naData(obra).some((item) => !ehNaoTrabalhado(item, date)));
      return { date, obras: active, conflict: working.length > 1 };
    });
    const weekly = semanas(periodo).map((start) => {
      const days = daily.filter((day) => day.date >= start && day.date <= addDays(start, 6));
      const active = [...new Map(days.flatMap((day) => day.obras).map((obra) => [obra.id, obra])).values()];
      return { start, days: days.filter((day) => day.obras.length).length, obras: active, conflict: days.some((day) => day.conflict) };
    });
    return { mestre, obras: [...new Map(works.map((obra) => [obra.id, obra])).values()], diasProgramados: daily.filter((day) => day.obras.length).length, freeDays: daily.filter((day) => !day.obras.length).length, conflictDays: daily.filter((day) => day.conflict).length, daily, weekly };
  });
}

/** Mondays of the weeks that touch the period. */
function semanas(periodo: PeriodoCivil): string[] {
  const fim = addDays(periodo.inicio, periodo.dias - 1);
  const lista: string[] = [];
  for (let dia = weekStart(periodo.inicio); dia <= fim; dia = addDays(dia, 7)) lista.push(dia);
  return lista;
}

export function calculateIndicators(obras: ObraCronograma[], periodo?: PeriodoCivil): CronogramaIndicators { const workloads = buildWorkloads(obras, periodo); return { running: obras.filter((obra) => obra.status === 'EM ANDAMENTO').length, waiting: obras.filter((obra) => obra.status === 'AGUARDANDO RECURSO').length, allocated: workloads.length, unassigned: obras.filter((obra) => obra.mestresPlanejados.length === 0).length, conflicts: workloads.reduce((sum, item) => sum + item.conflictDays, 0) }; }
export function plannedDays(obra: ObraCronograma) { return obra.inicioPlanejado && obra.tempoPlanejado ? eachDay(obra.inicioPlanejado, obra.tempoPlanejado) : []; }

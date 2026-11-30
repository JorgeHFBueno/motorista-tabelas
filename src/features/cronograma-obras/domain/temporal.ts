import { MONTHS, type CivilDate } from './models';
const parse = (value: CivilDate) => new Date(`${value}T00:00:00Z`);
const format = (value: Date): CivilDate => value.toISOString().slice(0, 10);
export function isValidCivilDate(value: string): value is CivilDate { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = parse(value); return Number.isFinite(date.getTime()) && format(date) === value; }
export function addDays(inicio: CivilDate, days: number): CivilDate { const date = parse(inicio); date.setUTCDate(date.getUTCDate() + days); return format(date); }
export function inclusiveCivilDays(inicio: string | null | undefined, fim: string | null | undefined): number | null {
  if (!inicio || !fim || !isValidCivilDate(inicio) || !isValidCivilDate(fim)) return null;
  const day = (value: CivilDate) => Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10))) / 86_400_000;
  const result = day(fim) - day(inicio) + 1;
  return result > 0 ? result : null;
}
/** Convenção MK2: dias corridos inclusivos; duração 1 ocupa somente a data inicial. */
export function calculatedEnd(inicio: CivilDate, tempoPlanejado: number): CivilDate { return addDays(inicio, Math.max(tempoPlanejado, 1) - 1); }
/** Mantém a UI estável enquanto uma data ainda está sendo digitada. */
export function tryCalculatedEnd(inicio: string, tempoPlanejado: number): CivilDate | null { return isValidCivilDate(inicio) && Number.isFinite(tempoPlanejado) && tempoPlanejado > 0 ? calculatedEnd(inicio, tempoPlanejado) : null; }
export function eachDay(inicio: CivilDate, tempoPlanejado: number): CivilDate[] { return Array.from({ length: Math.max(0, tempoPlanejado) }, (_, index) => addDays(inicio, index)); }
export function intersectsRange(inicio: CivilDate, tempo: number, rangeInicio: CivilDate, rangeTempo: number): boolean { return inicio <= calculatedEnd(rangeInicio, rangeTempo) && calculatedEnd(inicio, tempo) >= rangeInicio; }
export function weekStart(value: CivilDate): CivilDate { const date = parse(value); const day = date.getUTCDay() || 7; date.setUTCDate(date.getUTCDate() - day + 1); return format(date); }
export function monthDays(value: CivilDate): number { const date = parse(`${value.slice(0, 7)}-01`); return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(); }
export function countIntersection(inicio: CivilDate, tempo: number, bucketInicio: CivilDate, bucketTempo: number): number { return eachDay(inicio, tempo).filter((day) => intersectsRange(bucketInicio, bucketTempo, day, 1)).length; }
export function daysInWeek(inicio: CivilDate, tempo: number, week: CivilDate): number { return countIntersection(inicio, tempo, weekStart(week), 7); }
export function weeklyAllocation(inicio: CivilDate, tempo: number, week: CivilDate): { days: number; offset: number } { const start = weekStart(week); const occupied = eachDay(inicio, tempo).filter((day) => day >= start && day <= addDays(start, 6)); return { days: occupied.length, offset: occupied.length ? eachDay(start, 7).indexOf(occupied[0]) : 0 }; }
export function daysInMonth(inicio: CivilDate, tempo: number, month: CivilDate): number { const start = `${month.slice(0, 7)}-01`; return countIntersection(inicio, tempo, start, monthDays(start)); }
export function yearDays(year: number): CivilDate[] { return eachDay(`${year}-01-01`, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 366 : 365); }
export function dailyHeader(year: number) { return yearDays(year).map((date) => ({ date, label: date.slice(8), month: MONTHS[Number(date.slice(5, 7)) - 1], isWeekStart: weekStart(date) === date, isMonthStart: date.slice(8) === '01' })); }
export function weeklyHeader(year: number): CivilDate[] { const first = weekStart(`${year}-01-01`); const last = `${year}-12-31`; const result: CivilDate[] = []; for (let date = first; date <= last; date = addDays(date, 7)) result.push(date); return result; }
export function weeklyTimelineCells(year: number) {
  return weeklyHeader(year).map((date, index, weeks) => ({ date, isMonthStart: index === 0 || date.slice(0, 7) !== weeks[index - 1].slice(0, 7), isYearStart: index === 0 || date.slice(0, 4) !== weeks[index - 1].slice(0, 4) }));
}
/** A weekly bucket belongs to the month containing its Monday (the bucket start). */
export function weeklyMonthGroups(year: number): Array<{ label: string; start: CivilDate; weeks: number }> {
  return weeklyTimelineCells(year).reduce<Array<{ label: string; start: CivilDate; weeks: number }>>((groups, cell) => {
    const label = MONTHS[Number(cell.date.slice(5, 7)) - 1];
    const current = groups.at(-1);
    if (!cell.isMonthStart && current?.label === label) current.weeks += 1;
    else groups.push({ label, start: cell.date, weeks: 1 });
    return groups;
  }, []);
}
export function monthlyHeader(year: number) { return MONTHS.map((label, index) => ({ label, start: `${year}-${String(index + 1).padStart(2, '0')}-01` })); }
/** A stretch of civil days: the first day and how many. */
export type PeriodoCivil = { inicio: CivilDate; dias: number };
/** Start of the CronoObra calendar (2026-11-30: fixed in October 2026, the months before are not shown). */
export const INICIO_CALENDARIO_CRONOOBRA: CivilDate = '2026-10-01';
/** CronoObra calendar: from 1 Oct 2026 to the last day of the second month after today (today in Nov/26: up to 31/01/27). */
export function janelaCalendario(hoje: CivilDate = todayCivil()): PeriodoCivil {
  const fim = format(new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) + 2, 0)));
  return { inicio: INICIO_CALENDARIO_CRONOOBRA, dias: inclusiveCivilDays(INICIO_CALENDARIO_CRONOOBRA, fim) ?? 1 };
}
/** Calendar date in the browser's local timezone, kept in the YYYY-MM-DD civil contract. */
export function todayCivil(): CivilDate { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; }
/** Display-only formatter. Civil dates remain ISO strings throughout the domain. */
export function formatDateShort(date: CivilDate | null | undefined): string { return date ? `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(2, 4)}` : '—'; }
/** Kept for existing callers; all UI date labels now use the compact format. */
export const dateLabel = formatDateShort;

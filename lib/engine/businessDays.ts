import type { IsoDate } from "@/lib/contracts";

/** Aritmética de fechas ISO (YYYY-MM-DD) en UTC para evitar corrimientos por huso. */
const DAY = 86_400_000;
const toMs = (d: IsoDate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromMs = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

export type Holidays = ReadonlySet<IsoDate>;

export const addDays = (d: IsoDate, n: number): IsoDate => fromMs(toMs(d) + n * DAY);
export const diffDays = (from: IsoDate, to: IsoDate): number => Math.round((toMs(to) - toMs(from)) / DAY);
export const dayOfWeek = (d: IsoDate): number => new Date(toMs(d)).getUTCDay(); // 0 = domingo

export function isValidIsoDate(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && fromMs(toMs(d)) === d;
}

export function isBusinessDay(d: IsoDate, holidays: Holidays): boolean {
  const w = dayOfWeek(d);
  return w !== 0 && w !== 6 && !holidays.has(d);
}

/** Día hábil estrictamente anterior a d. */
export function prevBusinessDay(d: IsoDate, holidays: Holidays): IsoDate {
  let x = addDays(d, -1);
  while (!isBusinessDay(x, holidays)) x = addDays(x, -1);
  return x;
}

/** Día hábil estrictamente posterior a d. */
export function nextBusinessDay(d: IsoDate, holidays: Holidays): IsoDate {
  let x = addDays(d, 1);
  while (!isBusinessDay(x, holidays)) x = addDays(x, 1);
  return x;
}

export const onOrPrevBusinessDay = (d: IsoDate, h: Holidays): IsoDate => (isBusinessDay(d, h) ? d : prevBusinessDay(d, h));
export const onOrNextBusinessDay = (d: IsoDate, h: Holidays): IsoDate => (isBusinessDay(d, h) ? d : nextBusinessDay(d, h));

export function addBusinessDays(d: IsoDate, n: number, holidays: Holidays): IsoDate {
  let x = d;
  for (let i = 0; i < Math.abs(n); i++) x = n > 0 ? nextBusinessDay(x, holidays) : prevBusinessDay(x, holidays);
  return x;
}

export function businessDaysBetween(from: IsoDate, to: IsoDate, holidays: Holidays): number {
  let n = 0;
  for (let x = from; x < to; x = addDays(x, 1)) if (isBusinessDay(addDays(x, 1), holidays)) n++;
  return n;
}

/** Último día del mes de una fecha. */
export function lastDayOfMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

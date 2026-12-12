import type { Ars, FundStats, IsoDate, ProjectionPoint } from "@/lib/contracts";
import { diffDays } from "./businessDays";

export interface PriceBar {
  date: IsoDate;
  close: number;
}

/**
 * Rendimiento y riesgo de un FCI a partir de su cuotaparte diaria (get_price_history de IOL).
 * - tna: rendimiento del período anualizado en forma simple (× 365 / días corridos).
 * - volatility: desvío de los retornos diarios × √252.
 * - maxDrawdown: peor caída desde un máximo previo (0,003 = −0,3 %).
 * - downDays: ruedas en que la cuotaparte bajó.
 */
export function fundStatsFromBars(bars: PriceBar[]): Pick<FundStats, "from" | "to" | "days" | "tna" | "volatility" | "maxDrawdown" | "downDays"> | null {
  const b = bars.filter((x) => x.close > 0).sort((x, y) => x.date.localeCompare(y.date));
  if (b.length < 10) return null;
  const first = b[0];
  const last = b[b.length - 1];
  const days = diffDays(first.date, last.date);
  if (days < 7) return null;
  const rets: number[] = [];
  let peak = first.close;
  let maxDrawdown = 0;
  let downDays = 0;
  for (let i = 1; i < b.length; i++) {
    if (b[i].close === b[i - 1].close && b[i].date > b[i - 1].date) continue; // fin de semana repetido
    const r = b[i].close / b[i - 1].close - 1;
    rets.push(r);
    if (r < 0) downDays++;
    peak = Math.max(peak, b[i].close);
    maxDrawdown = Math.max(maxDrawdown, 1 - b[i].close / peak);
  }
  const mean = rets.reduce((a, r) => a + r, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / Math.max(1, rets.length - 1));
  return {
    from: first.date,
    to: last.date,
    days,
    tna: round4(((last.close / first.close - 1) * 365) / days),
    volatility: round4(sd * Math.sqrt(252)),
    maxDrawdown: round4(maxDrawdown),
    downDays,
  };
}

/** FCI de renta fija para el excedente: el de mayor TNA entre los que no cayeron más de 1 % en el período. */
export function pickSurplusFund(funds: FundStats[], maxDrawdown = 0.01): FundStats | undefined {
  return funds
    .filter((f) => f.fciType === "renta_fija_pesos" && f.maxDrawdown <= maxDrawdown)
    .sort((a, b) => b.tna - a.tna)[0];
}

/** Ganancia de `principal` a 3/6/12 meses reinvirtiendo mensualmente; escenarios con tasas explícitas. */
export function projectPrincipal(principal: Ars, rates: { pessimistic: number; base: number; optimistic: number }): ProjectionPoint[] {
  const gain = (rate: number, months: number) => Math.round(principal * (Math.pow(1 + Math.max(0, rate) / 12, months) - 1));
  return ([3, 6, 12, 24] as const).map((months) => ({
    months,
    pessimistic: gain(rates.pessimistic, months),
    base: gain(rates.base, months),
    optimistic: gain(rates.optimistic, months),
  }));
}

/** Mediana (para la tasa de plazo fijo de los bancos). */
export function median(xs: number[]): number {
  const s = xs.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const round4 = (x: number) => Math.round(x * 10_000) / 10_000;

/**
 * Acciones: rendimiento esperado = promedio histórico del S&P 500 (~10 % anual, en dólares, sin tipo de cambio).
 * Escenarios explícitos: un mal año (−20 %, como 2022) y uno bueno (+25 %). No sale de IOL: se aclara en la UI.
 */
/** Escenarios de acciones en torno al promedio histórico del S&P 500 (10 % anual), todos positivos. */
export const STOCK_RETURNS = { pessimistic: 0.05, base: 0.1, optimistic: 0.15 } as const;

/** Ganancia (o pérdida) de `amount` en acciones a 3/6/12 meses, con rendimiento anual compuesto. */
/** Escenarios en pesos: (1 + rendimiento en dólares) × (1 + devaluación) − 1. */
export function stockReturnsArs(devaluation: number, r = STOCK_RETURNS) {
  const f = (x: number) => (1 + x) * (1 + devaluation) - 1;
  return { pessimistic: f(r.pessimistic), base: f(r.base), optimistic: f(r.optimistic) };
}

export function projectStocks(amount: Ars, r: { pessimistic: number; base: number; optimistic: number } = STOCK_RETURNS): ProjectionPoint[] {
  const g = (rate: number, months: number) => Math.round(amount * (Math.pow(1 + rate, months / 12) - 1));
  return ([3, 6, 12, 24] as const).map((months) => ({
    months,
    pessimistic: g(r.pessimistic, months),
    base: g(r.base, months),
    optimistic: g(r.optimistic, months),
  }));
}

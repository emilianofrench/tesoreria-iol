import type { Analysis, Ars, CashEvent, DailyBalance, IsoDate, MonthlyFlowRow } from "@/lib/contracts";
import { addDays, isBusinessDay, type Holidays } from "./businessDays";
import { categorySummary, dailyAverageSpend } from "./flow";

export interface AnalyzeInput {
  asOf: IsoDate;
  startingBalance: Ars;
  events: CashEvent[];
  flow: MonthlyFlowRow[] | null;
  holidays: Holidays;
  horizonDays?: number;
}

export const BIG_OUTFLOW_SHARE = 0.2;

/** Saldo diario proyectado SIN invertir nada, a partir del saldo inicial y los eventos. */
export function dailyBalances(asOf: IsoDate, startingBalance: Ars, events: CashEvent[], horizonDays: number, holidays: Holidays): DailyBalance[] {
  const byDay = new Map<IsoDate, { inflow: number; outflow: number }>();
  for (const e of events) {
    const d = byDay.get(e.businessDate) ?? { inflow: 0, outflow: 0 };
    if (e.type === "ingreso") d.inflow += e.amount;
    else d.outflow += e.amount;
    byDay.set(e.businessDate, d);
  }
  let balance = startingBalance;
  const out: DailyBalance[] = [];
  for (let i = 0; i < horizonDays; i++) {
    const date = addDays(asOf, i);
    const { inflow, outflow } = byDay.get(date) ?? { inflow: 0, outflow: 0 };
    balance += inflow - outflow;
    out.push({ date, isBusinessDay: isBusinessDay(date, holidays), inflow, outflow, balance });
  }
  return out;
}

export function analyze(input: AnalyzeInput): Analysis {
  const horizonDays = input.horizonDays ?? 90;
  const end = addDays(input.asOf, horizonDays - 1);
  const events = input.events.filter((e) => e.businessDate >= input.asOf && e.businessDate <= end);
  const daily = dailyBalances(input.asOf, input.startingBalance, events, horizonDays, input.holidays);
  const inflows = events.filter((e) => e.type === "ingreso").reduce((a, e) => a + e.amount, 0);
  const outflows = events.filter((e) => e.type === "egreso").reduce((a, e) => a + e.amount, 0);
  const avg = dailyAverageSpend(input.flow, events, horizonDays);
  const min = daily.reduce((m, d) => (d.balance < m.balance ? d : m), daily[0]);
  return {
    asOf: input.asOf,
    horizonDays,
    startingBalance: input.startingBalance,
    dailyAverageSpend: avg,
    events,
    daily,
    categories: categorySummary(input.flow, events, horizonDays),
    totals: { inflows, outflows, net: inflows - outflows },
    minBalance: { date: min.date, amount: min.balance },
    shortfalls: daily.filter((d) => d.balance < 0).map((d) => ({ date: d.date, amount: d.balance })),
    bigOutflows: events.filter((e) => e.type === "egreso" && e.amount > BIG_OUTFLOW_SHARE * avg * 30),
  };
}

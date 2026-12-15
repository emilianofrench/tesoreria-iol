import type { Analysis, CashEvent, MonthlyFlowRow, Plan, ScenarioChange, ScenarioSide } from "@/lib/contracts";

/** Límites de lo que se puede simular (en %, y días de colchón). */
export const SCENARIO_LIMITS = { sales: [-60, 60], spend: [-40, 60], cushionDays: [0, 120] } as const;

/** Mueve ingresos y egresos por igual en todo el horizonte. El gasto también cambia el promedio diario (y el colchón). */
export function applyScenario(events: CashEvent[], flow: MonthlyFlowRow[] | null, change: ScenarioChange): { events: CashEvent[]; flow: MonthlyFlowRow[] | null } {
  const sales = 1 + change.sales / 100;
  const spend = 1 + change.spend / 100;
  return {
    events: events.map((e) => ({ ...e, amount: Math.round(e.amount * (e.type === "ingreso" ? sales : spend)) })),
    flow: flow?.map((r) => ({
      ...r,
      ingresos: Math.round(r.ingresos * sales),
      gastos: Object.fromEntries(Object.entries(r.gastos).map(([k, v]) => [k, Math.round(v * spend)])),
    })) ?? null,
  };
}

/** Lo que se compara entre el plan de hoy y el escenario. */
export function scenarioSide(analysis: Analysis, plan: Plan, cushionDays: number): ScenarioSide {
  return {
    cushionDays,
    coveredDays: plan.coveredDays,
    layers: plan.layers,
    minBalance: analysis.minBalance,
    shortfall: analysis.shortfalls[0] ?? null,
    yield3m: plan.projection.find((p) => p.months === 3)?.base ?? 0,
    daily: analysis.daily.map(({ date, balance }) => ({ date, balance })),
  };
}

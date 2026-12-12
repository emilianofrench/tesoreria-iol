import type { ProjectionPoint, Suggestion, TreasuryPolicy } from "@/lib/contracts";

/**
 * Rendimiento estimado a 3/6/12 meses de lo invertido (caución + FCI), suponiendo
 * reinversión mensual a la TNA promedio ponderada. Escenarios: TNA ± scenarioMargin.
 * Es una estimación, no una garantía.
 */
export function project(suggestions: Suggestion[], policy: TreasuryPolicy): ProjectionPoint[] {
  const invested = suggestions.filter((s) => s.instrument !== "efectivo" && s.tna !== null);
  const total = invested.reduce((a, s) => a + s.amount, 0);
  const tna = total > 0 ? invested.reduce((a, s) => a + s.amount * (s.tna ?? 0), 0) / total : 0;
  const gain = (rate: number, months: number) => Math.round(total * (Math.pow(1 + Math.max(0, rate) / 12, months) - 1));
  return ([3, 6, 12] as const).map((months) => ({
    months,
    pessimistic: gain(tna - policy.scenarioMargin, months),
    base: gain(tna, months),
    optimistic: gain(tna + policy.scenarioMargin, months),
  }));
}

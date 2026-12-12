import type { Analysis, Ars, BondPoint, IsoDate, Plan } from "@/lib/contracts";
import { addDays, onOrNextBusinessDay, prevBusinessDay, type Holidays } from "./businessDays";
import { groupPayments } from "./plan";

/** Letras/bonos de menos de MIN_BOND_DAYS no compensan contra la caución. */
export const MIN_BOND_DAYS = 14;

/**
 * La letra con mayor TIR que paga (en día hábil) en o antes de `deadline`.
 * Solo puntos "fitted" de la curva y con al menos MIN_BOND_DAYS al vencimiento.
 */
export function pickBond(points: BondPoint[], deadline: IsoDate, holidays: Holidays, minDays = MIN_BOND_DAYS): BondPoint | undefined {
  return points
    .filter((p) => p.state === "fitted" && p.days >= minDays && onOrNextBusinessDay(p.maturityDate, holidays) <= deadline)
    .sort((a, b) => b.tir - a.tir || b.days - a.days)[0];
}

export interface BondCandidate {
  suggestionId: string;
  deadline: IsoDate;
  amount: Ars;
  bond: BondPoint;
  covers: string[];
}

/**
 * Para cada caución del plan, busca letras que venzan antes de lo que esa plata tiene que
 * pagar. Una caución que cubre varios pagos lejanos se abre en una escalera de letras
 * (una por grupo de pagos). El excedente puede ir hasta el final del horizonte.
 */
export function bondCandidates(plan: Plan, analysis: Analysis, points: BondPoint[], holidays: Holidays): BondCandidate[] {
  const out: BondCandidate[] = [];
  const horizonEnd = addDays(analysis.asOf, analysis.horizonDays - 1);
  for (const s of plan.suggestions.filter((x) => x.instrument === "caucion")) {
    if (s.layer === "excedente") {
      const bond = pickBond(points, horizonEnd, holidays);
      if (bond) out.push({ suggestionId: s.id, deadline: horizonEnd, amount: s.amount, bond, covers: [] });
      continue;
    }
    const events = analysis.events.filter((e) => s.covers.includes(e.id));
    let remaining = s.amount;
    for (const g of groupPayments(events, holidays)) {
      if (remaining <= 0) break;
      const deadline = prevBusinessDay(g[0].businessDate, holidays);
      const bond = pickBond(points, deadline, holidays);
      const need = Math.min(remaining, g.reduce((a, e) => a + e.amount, 0));
      remaining -= need;
      if (bond) out.push({ suggestionId: s.id, deadline, amount: need, bond, covers: g.map((e) => e.id) });
    }
  }
  return out;
}

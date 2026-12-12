import "server-only";
import type { BondAlternative, BondsResponse, Plan } from "@/lib/contracts";
import { getIol } from "@/lib/iol";
import { bondCandidates } from "@/lib/engine/bonds";
import { diffDays } from "@/lib/engine/businessDays";
import { ars, fecha, pct } from "@/lib/engine/format";
import { computeAnalysis } from "./domain";
import { fail } from "./http";
import { readJson } from "./store";

export const BOND_CURVE = "ars-fija-soberana";

/** Alternativas con LECAP/BONCAP a las cauciones del plan. Solo simula: la app no opera bonos. */
export async function computeBonds(): Promise<BondsResponse> {
  const plan = (await readJson<Plan>("plan")) ?? fail("MISSING_DATA", "Primero armá el plan.");
  const { analysis, onboarding, holidays } = await computeAnalysis();
  const iol = getIol();
  const curve = await iol.getYieldCurve(BOND_CURVE);
  const cands = bondCandidates(plan, analysis, curve.points, holidays);

  const alternatives: BondAlternative[] = [];
  for (const c of cands) {
    const sug = plan.suggestions.find((s) => s.id === c.suggestionId)!;
    const simulation = await iol.simulateFixedIncome(c.bond.ticker, c.amount).catch(() => null);
    if (!simulation) continue;
    const days = Math.max(1, diffDays(simulation.settlementDate, simulation.maturityDate));
    const caucionGainSameDays = Math.round((simulation.amountInvested * (sug.tna ?? 0) * days) / 365);
    const extraGain = simulation.gain - caucionGainSameDays;
    alternatives.push({
      suggestionId: c.suggestionId,
      deadline: c.deadline,
      amount: c.amount,
      bond: c.bond,
      simulation,
      caucionGainSameDays,
      extraGain,
      reasonText:
        `${c.bond.ticker} vence el ${fecha(c.bond.maturityDate)} (TIR ${pct(c.bond.tir)}), antes del ${fecha(c.deadline)}. ` +
        `Ganancia estimada ${ars(simulation.gain)} vs ${ars(caucionGainSameDays)} renovando caución al ${sug.tna !== null ? pct(sug.tna) : "s/d"}` +
        (extraGain > 0 ? ` (+${ars(extraGain)}).` : ". La caución rinde igual o más.") +
        " Ojo: si hay que vender antes del vencimiento, el precio puede variar.",
    });
  }
  return {
    asOf: curve.asOf ?? new Date().toISOString(),
    curveLabel: curve.label,
    allowedByPolicy: onboarding.policy.allowedInstruments.includes("bono"),
    alternatives: alternatives.sort((a, b) => b.extraGain - a.extraGain),
    disclaimer: "estimación, no garantía",
    note: "Simulado con precios de IOL. La app no opera bonos: si te interesa, se compra desde IOL.",
  };
}

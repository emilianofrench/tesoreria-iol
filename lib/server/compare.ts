import "server-only";
import type { Benchmark, Plan, PlanComparison, PlanOption, PlanOptionLine, PlanProfile } from "@/lib/contracts";
import { projectPrincipal } from "@/lib/engine/funds";
import { ars, pct } from "@/lib/engine/format";
import { bondCandidates, type BondCandidate } from "@/lib/engine/bonds";
import { getIol } from "@/lib/iol";
import { BOND_CURVE } from "./bonds";
import { planContext } from "./domain";
import { getPlazoFijo, getStockIdeas } from "./funds";

/** Dos planes (Prudente / Más rendimiento) contra plazo fijo y "dejarla quieta". Todo calculado, nada de LLM. */
export async function computeComparison(): Promise<PlanComparison> {
  const ctx = await planContext();
  const policy = ctx.onboarding.policy;
  const margin = policy.scenarioMargin;
  const selected: PlanProfile = policy.profile === "rendimiento" && ctx.canRendimiento ? "rendimiento" : "conservador";
  const [pf, stockIdeas] = await Promise.all([
    getPlazoFijo(),
    policy.allowedInstruments.includes("acciones") ? getStockIdeas(policy.sectors ?? []) : Promise.resolve([]),
  ]);

  const cons = ctx.build("conservador");
  const principal = cons.suggestions.reduce((a, s) => a + s.amount, 0);
  const fundName = (asset?: string) => ctx.funds.find((f) => f.asset === asset)?.description;

  const option = (profile: PlanProfile, plan: Plan, bonds: BondCandidate[] = []): PlanOption => {
    const lines = new Map<string, PlanOptionLine>();
    for (const s of plan.suggestions) {
      const label =
        s.instrument === "caucion" ? "Caución" :
        s.instrument === "fci_mm" ? `FCI ${fundName(policy.fciMoneyMarketAsset) ?? "money market"}` :
        s.instrument === "fci_rf" ? `FCI ${ctx.surplus?.description ?? "renta fija"}` : "Efectivo";
      const l = lines.get(label);
      if (l) {
        l.tna = l.tna !== null && s.tna !== null ? (l.tna * l.amount + s.tna * s.amount) / (l.amount + s.amount) : (l.tna ?? s.tna);
        l.amount += s.amount;
      } else lines.set(label, { label, instrument: s.instrument, amount: s.amount, tna: s.tna, tnaSource: s.tnaSource });
    }
    // Pagos lejanos en LECAP: esa parte de la caución pasa a la letra (TNA de la curva de IOL).
    for (const b of bonds) {
      const c = lines.get("Caución");
      if (!c || c.amount < b.amount) continue;
      c.amount -= b.amount;
      const label = `LECAP ${b.bond.ticker}`;
      const l = lines.get(label);
      if (l) l.amount += b.amount;
      else lines.set(label, { label, instrument: "bono", amount: b.amount, tna: b.bond.tna ?? b.bond.tir, tnaSource: "iol" });
    }
    if (lines.get("Caución")?.amount === 0) lines.delete("Caución");
    const tna = principal > 0 ? [...lines.values()].reduce((a, l) => a + l.amount * (l.tna ?? 0), 0) / principal : 0;
    const rfShare = principal > 0 ? plan.suggestions.filter((s) => s.instrument === "fci_rf").reduce((a, s) => a + s.amount, 0) / principal : 0;
    const vol = rfShare * (ctx.surplus?.volatility ?? 0);
    const worstDrawdown = rfShare * (ctx.surplus?.maxDrawdown ?? 0);
    const rend = profile === "rendimiento";
    return {
      profile,
      label: rend ? "Más rendimiento" : "Prudente",
      summary: rend
        ? `Mismo colchón; ${bonds.length ? `los pagos lejanos se cubren con LECAP que vencen antes de cada pago (${bonds.length} tramos) y ` : ""}el excedente va a ${ctx.surplus?.description ?? "un FCI de renta fija"} (${pct(ctx.surplus?.tna ?? 0)} TNA en 90 días según IOL).`
        : `Colchón en ${fundName(policy.fciMoneyMarketAsset) ?? "efectivo"}${ctx.mm ? ` (${pct(ctx.mm.tna)} TNA en 90 días según IOL)` : ""} y cauciones que vencen antes de cada pago.`,
      risk: rend ? "medio" : "bajo",
      riskText: rend
        ? `${bonds.length ? "Si hubiera que vender una LECAP antes de que venza, el precio puede variar. " : ""}La cuotaparte del FCI de renta fija bajó ${ctx.surplus?.downDays ?? 0} días en los últimos 90; peor caída ${pct(-(ctx.surplus?.maxDrawdown ?? 0))}.`
        : `${ctx.mm ? (ctx.mm.downDays ? `La cuotaparte del money market bajó ${ctx.mm.downDays} días en los últimos 90` : "La cuotaparte del money market no bajó ningún día en los últimos 90") : "Sin FCI de renta fija"}; la caución es a tasa fija.`,
      liquidity: rend
        ? "Colchón con rescate inmediato; el excedente en renta fija puede tardar 1 día hábil o más en acreditarse."
        : "Colchón con rescate inmediato; cada caución vuelve antes del pago que cubre.",
      layers: plan.layers,
      lines: [...lines.values()].sort((a, b) => b.amount - a.amount),
      tna,
      projection: projectPrincipal(principal, { pessimistic: tna - margin - vol, base: tna, optimistic: tna + margin }),
      worstDrawdown,
      operationsToday: plan.operations.length,
      selected: selected === profile,
      extras: rend && bonds.length
        ? ["Las LECAP la app no las opera: se compran desde IOL (mirá “Letras vs. caución” con la simulación de IOL). Hoy se ejecuta el FCI y la escalera de cauciones."]
        : [],
    };
  };

  const options = [option("conservador", cons)];
  if (ctx.canRendimiento) {
    const rendPlan = ctx.build("rendimiento");
    let bonds: BondCandidate[] = [];
    if (policy.allowedInstruments.includes("bono")) {
      const curve = await getIol().getYieldCurve(BOND_CURVE).catch(() => null);
      if (curve) {
        const caucionTna = (id: string) => rendPlan.suggestions.find((x) => x.id === id)?.tna ?? 0;
        bonds = bondCandidates(rendPlan, ctx.analysis, curve.points, ctx.holidays)
          .filter((b) => (b.bond.tna ?? b.bond.tir) > caucionTna(b.suggestionId));
      }
    }
    options.push(option("rendimiento", rendPlan, bonds));
  }

  const benchmarks: Benchmark[] = [
    {
      id: "plazo_fijo",
      label: "Si lo dejás en plazo fijo",
      tna: pf.tna,
      source: pf.source,
      detail: `TNA a 30 días, mediana de ${pf.banks} bancos${pf.bna ? ` (Banco Nación ${pct(pf.bna)})` : ""}. La plata queda inmovilizada 30 días: no cubre los pagos de antes.`,
      projection: projectPrincipal(principal, { pessimistic: pf.tna, base: pf.tna, optimistic: pf.tna }),
    },
    {
      id: "quieta",
      label: "Si la dejás quieta",
      tna: 0,
      source: "—",
      detail: "En la cuenta, sin invertir: no rinde nada.",
      projection: projectPrincipal(principal, { pessimistic: 0, base: 0, optimistic: 0 }),
    },
  ];

  const notes = [
    `Comparación sobre toda tu caja: ${ars(principal)}. En los dos planes los pagos quedan cubiertos igual.`,
    "Tasas de FCI: rendimiento de la cuotaparte en los últimos 90 días (get_price_history de IOL). Caución: tasa de IOL.",
  ];
  if (!ctx.canRendimiento) {
    notes.push(policy.allowedInstruments.includes("fci_rf")
      ? "No hay datos de FCI de renta fija en IOL para armar el plan “Más rendimiento”."
      : "Para ver el plan “Más rendimiento”, sumá FCI de renta fija en tus preferencias.");
  }
  return {
    asOf: ctx.analysis.asOf,
    principal,
    options,
    benchmarks,
    funds: ctx.funds,
    stockIdeas,
    notes,
    disclaimer: "estimación, no garantía",
  };
}

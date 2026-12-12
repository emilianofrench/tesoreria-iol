import "server-only";
import type { Benchmark, Plan, PlanComparison, PlanOption, PlanOptionLine, PlanProfile } from "@/lib/contracts";
import { projectPrincipal, projectStocks, STOCK_RETURNS, stockReturnsArs } from "@/lib/engine/funds";
import { config } from "@/lib/config";
import { ars, pct } from "@/lib/engine/format";
import { bondCandidates, type BondCandidate } from "@/lib/engine/bonds";
import { getIol } from "@/lib/iol";
import { BOND_CURVE } from "./bonds";
import { planContext } from "./domain";
import { getOnIdeas, getStockIdeas } from "./funds";

/** Planes sin acciones (Prudente / Más rendimiento) y con acciones, contra plazo fijo y "dejarla quieta". Todo calculado, nada de LLM. */
export async function computeComparison(): Promise<PlanComparison> {
  const ctx = await planContext();
  const policy = ctx.onboarding.policy;
  const margin = policy.scenarioMargin;
  const horizonMonths = policy.horizonMonths ?? 12;
  // Acciones solo si el plan dura un año o más.
  const wantsStocks = policy.allowedInstruments.includes("acciones") && horizonMonths >= 12;
  const useRf = !!ctx.surplus && policy.allowedInstruments.includes("fci_rf");
  const selected: PlanProfile =
    policy.profile === "rendimiento" || policy.profile === "acciones" ? "rendimiento" : "conservador";
  const [stockIdeas, onIdeas] = await Promise.all([
    wantsStocks ? getStockIdeas(policy.sectors ?? []) : Promise.resolve([]),
    policy.allowedInstruments.includes("bono") ? getOnIdeas() : Promise.resolve([]),
  ]);

  const cons = ctx.build("conservador");
  const principal = cons.suggestions.reduce((a, s) => a + s.amount, 0);
  const fundName = (asset?: string) => ctx.funds.find((f) => f.asset === asset)?.description;

  const STOCKS = "Acciones y CEDEARs";
  const deval = config.expectedDevaluation;
  const STOCK_ARS = stockReturnsArs(deval);
  // Tasas de caución de IOL: la mejor del menú y la de 1 día (colchón ajustado).
  const quotes = ctx.market.caucion.filter((q) => q.tna !== null);
  const bestCaucion = quotes.reduce((m, q) => Math.max(m, q.tna ?? 0), 0) || ctx.market.fallbackTna;
  const oneDay = quotes.find((q) => q.days === 1)?.tna ?? bestCaucion;
  const ONE_DAY = "Caución a 1 día (colchón ajustado)";
  /**
   * "Más rendimiento" siempre rinde más que "Prudente": la mitad del colchón va a caución a 1 día (se renueva cada
   * día, se cobra al siguiente) y el FCI de renta fija se usa solo si rinde más que la caución.
   */
  const tuneForYield = (lines: Map<string, PlanOptionLine>) => {
    const add = (label: string, instrument: PlanOptionLine["instrument"], amount: number, tna: number) => {
      const l = lines.get(label);
      if (l) {
        l.tna = ((l.tna ?? 0) * l.amount + tna * amount) / (l.amount + amount);
        l.amount += amount;
      } else lines.set(label, { label, instrument, amount, tna, tnaSource: "iol" });
    };
    for (const [label, l] of [...lines]) {
      if (l.instrument === "fci_rf" && (l.tna ?? 0) < bestCaucion) {
        lines.delete(label);
        add("Caución", "caucion", l.amount, bestCaucion);
      }
      if (l.instrument === "fci_mm" && (l.tna ?? 0) < oneDay) {
        const half = Math.round(l.amount / 2);
        l.amount -= half;
        add(ONE_DAY, "caucion", half, oneDay);
      }
    }
  };
  const option = (profile: PlanProfile, plan: Plan, bonds: BondCandidate[] = []): PlanOption => {
    const lines = new Map<string, PlanOptionLine>();
    const stocks = profile === "rendimiento" && wantsStocks;
    for (const s of plan.suggestions) {
      if (stocks && s.layer === "excedente") {
        const l = lines.get(STOCKS);
        if (l) l.amount += s.amount;
        else lines.set(STOCKS, { label: STOCKS, instrument: "acciones", amount: s.amount, tna: STOCK_ARS.base, tnaSource: "estimada" });
        continue;
      }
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
    if (profile === "rendimiento") tuneForYield(lines);
    if (lines.get("Caución")?.amount === 0) lines.delete("Caución");
    const tna = principal > 0 ? [...lines.values()].reduce((a, l) => a + l.amount * (l.tna ?? 0), 0) / principal : 0;
    const rfShare = principal > 0 ? plan.suggestions.filter((s) => s.instrument === "fci_rf").reduce((a, s) => a + s.amount, 0) / principal : 0;
    const vol = rfShare * (ctx.surplus?.volatility ?? 0);
    const worstDrawdown = rfShare * (ctx.surplus?.maxDrawdown ?? 0);
    const rend = profile === "rendimiento";
    const stockAmt = lines.get(STOCKS)?.amount ?? 0;
    const fixedTna = principal - stockAmt > 0
      ? [...lines.values()].filter((l) => l.instrument !== "acciones").reduce((a, l) => a + l.amount * (l.tna ?? 0), 0) / (principal - stockAmt)
      : 0;
    if (stocks) {
      const fixed = projectPrincipal(principal - stockAmt, { pessimistic: fixedTna - margin - vol, base: fixedTna, optimistic: fixedTna + margin * 1.5 });
      const eq = projectStocks(stockAmt, STOCK_ARS);
      const sectorsTxt = (policy.sectors ?? []).length ? `sectores elegidos` : "varios sectores";
      return {
        profile,
        label: "Más rendimiento",
        summary: `Colchón ajustado (la mitad en caución a 1 día) y la misma escalera de cauciones${bonds.length ? `; los pagos lejanos en LECAP (${bonds.length} tramos)` : ""}; el excedente (${ars(stockAmt)}, la plata que no hace falta en 90 días) va a acciones y CEDEARs de ${sectorsTxt}.`,
        risk: "alto",
        riskText: `Para las acciones se toma el promedio histórico del S&P 500 (${pct(STOCK_RETURNS.base)} anual en dólares) más una devaluación estimada del ${pct(deval)} anual, porque los CEDEARs siguen al dólar: ${pct(STOCK_ARS.base)} anual en pesos (escenarios ${pct(STOCK_ARS.pessimistic)} a ${pct(STOCK_ARS.optimistic)}). Es un promedio de largo plazo: un año puntual puede dar menos.`,
        liquidity: "Colchón con rescate inmediato; las acciones se venden en el día, pero al precio que haya.",
        layers: plan.layers,
        lines: [...lines.values()].sort((a, b) => b.amount - a.amount),
        tna,
        projection: fixed.map((f, i) => ({
          months: f.months,
          pessimistic: f.pessimistic + eq[i].pessimistic,
          base: f.base + eq[i].base,
          optimistic: f.optimistic + eq[i].optimistic,
        })),
        worstDrawdown: 0,
        operationsToday: plan.operations.length,
        selected: selected === profile,
        extras: [
          stockAmt > 0
            ? "Las compras de acciones se preparan en Operaciones y se confirman con el link de IOL, como el resto."
            : "Hoy no hay excedente (todo hace falta para pagos en 90 días): no queda plata para acciones.",
          ...(onIdeas.length ? [`Obligaciones negociables (deuda de empresas) de ${onIdeas[0].curveLabel}: TIR según IOL.`] : []),
        ],
      };
    }
    return {
      profile,
      label: rend ? "Más rendimiento" : "Prudente",
      summary: rend
        ? `Colchón ajustado (la mitad en caución a 1 día, que se renueva cada día)${[
            bonds.length ? `los pagos lejanos se cubren con LECAP que vencen antes de cada pago (${bonds.length} tramos)` : "",
            useRf && ctx.surplus!.tna >= bestCaucion ? `el excedente va a ${ctx.surplus!.description} (${pct(ctx.surplus!.tna)} TNA en 90 días según IOL)` : "",
          ].filter(Boolean).map((t) => `; ${t}`).join("")}; el excedente, a la mejor tasa entre caución y renta fija.`
        : `Colchón en ${fundName(policy.fciMoneyMarketAsset) ?? "efectivo"}${ctx.mm ? ` (${pct(ctx.mm.tna)} TNA en 90 días según IOL)` : ""} y cauciones que vencen antes de cada pago.`,
      risk: rend ? "medio" : "bajo",
      riskText: rend
        ? `Si hubiera que vender un bono o una ON antes de que venza, el precio puede variar.${useRf ? ` La cuotaparte del FCI de renta fija bajó ${ctx.surplus!.downDays} días en los últimos 90; peor caída ${pct(-ctx.surplus!.maxDrawdown)}.` : ""}`
        : `${ctx.mm ? (ctx.mm.downDays ? `La cuotaparte del money market bajó ${ctx.mm.downDays} días en los últimos 90` : "La cuotaparte del money market no bajó ningún día en los últimos 90") : "Sin FCI de renta fija"}; la caución es a tasa fija.`,
      liquidity: rend
        ? "La mitad del colchón se rescata en el día y la otra mitad vuelve al día siguiente (caución a 1 día)."
        : "Colchón con rescate inmediato; cada caución vuelve antes del pago que cubre.",
      layers: plan.layers,
      lines: [...lines.values()].sort((a, b) => b.amount - a.amount),
      tna,
      projection: projectPrincipal(principal, { pessimistic: tna - margin - vol, base: tna, optimistic: tna + (rend ? margin * 1.5 : margin) }),
      worstDrawdown,
      operationsToday: plan.operations.length,
      selected: selected === profile,
      extras: [
        ...(rend && bonds.length ? ["Las LECAP la app no las opera: se compran desde IOL (mirá “Letras vs. caución”). Hoy se ejecuta el FCI y la escalera de cauciones."] : []),
        ...(rend && onIdeas.length ? [`Obligaciones negociables (deuda de empresas) de ${onIdeas[0].curveLabel}: TIR según IOL. Ojo con la moneda de la curva.`] : []),
      ],
    };
  };

  const options = [option("conservador", cons)];
  {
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
      id: "quieta",
      label: "Si la dejás quieta",
      tna: 0,
      source: "—",
      detail: "En la cuenta, sin invertir: no rinde nada.",
      projection: projectPrincipal(principal, { pessimistic: 0, base: 0, optimistic: 0 }),
    },
  ];

  const notes = [
    `Comparación sobre toda tu caja: ${ars(principal)}. En todos los planes los pagos quedan cubiertos igual.`,
    "Tasas de FCI: rendimiento de la cuotaparte en los últimos 90 días (get_price_history de IOL). Caución: tasa de IOL.",
  ];
  if (policy.allowedInstruments.includes("acciones") && !wantsStocks) notes.push("Las acciones entran si el plan dura un año o más.");
  return {
    asOf: ctx.analysis.asOf,
    horizonMonths,
    onIdeas,
    principal,
    options,
    benchmarks,
    funds: ctx.funds,
    stockIdeas,
    notes,
    disclaimer: "estimación, no garantía",
  };
}

import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { MarketSnapshot, ScenarioChange, TreasuryPolicy } from "@/lib/contracts";
import { addDays } from "./businessDays";
import { expandRecurrences, parseCalendar } from "./calendar";
import { analyze } from "./cashflow";
import { liquidSeries } from "./guardian";
import { buildPlan } from "./plan";
import { applyScenario, scenarioSide } from "./scenario";

const H = new Set(Object.values(JSON.parse(fs.readFileSync("data/feriados.json", "utf8")) as Record<string, { fecha: string }[]>).flat().map((f) => f.fecha));
const ASOF = "2026-12-15";
const market: MarketSnapshot = {
  fetchedAt: "", fallbackTna: 0.2, fci: [],
  caucion: [1, 7, 14, 30].map((days) => ({ days, dueDate: addDays(ASOF, days), tna: 0.2, minAmount: 100_000 })),
};
const csv = fs.readFileSync("data/samples/calendario.csv", "utf8").trim().split(/\r?\n/).map((l) => l.split(","));
const base = expandRecurrences(parseCalendar(csv).rows, ASOF, 90, H);

function run(change: Partial<ScenarioChange>, balance = 120_000_000) {
  const c: ScenarioChange = { sales: 0, spend: 0, cushionDays: 45, ...change };
  const policy: TreasuryPolicy = {
    cushionDays: c.cushionDays, allowedInstruments: ["efectivo", "caucion", "fci_mm"], maxCaucionDays: 30, maxPerOperation: 150_000,
    fciMoneyMarketAsset: "X", fciEstimatedTna: 0.2, scenarioMargin: 0.05,
  };
  const { events, flow } = applyScenario(base, null, c);
  const analysis = analyze({ asOf: ASOF, startingBalance: balance, events, flow, holidays: H });
  const plan = buildPlan({ analysis, policy, market, maxOperationArs: 150_000, holidays: H });
  return { analysis, plan, side: scenarioSide(analysis, plan, c.cushionDays) };
}

describe("comparador de escenarios", () => {
  it("sin cambios da lo mismo que el plan actual", () => {
    expect(applyScenario(base, null, { sales: 0, spend: 0, cushionDays: 45 }).events).toEqual(base);
  });
  it("vender menos baja solo los ingresos", () => {
    const { events } = applyScenario(base, null, { sales: -20, spend: 0, cushionDays: 45 });
    events.forEach((e, i) => expect(e.amount).toBe(e.type === "ingreso" ? Math.round(base[i].amount * 0.8) : base[i].amount));
    expect(run({ sales: -20 }).side.minBalance.amount).toBeLessThan(run({}).side.minBalance.amount);
  });
  it("gastar más achica los días cubiertos", () => {
    expect(run({ spend: 20 }).side.coveredDays).toBeLessThan(run({}).side.coveredDays);
  });
  it("más colchón deja más plata líquida", () => {
    expect(run({ cushionDays: 75 }).side.layers.liquidez).toBeGreaterThan(run({ cushionDays: 30 }).side.layers.liquidez);
  });
  it("si falta plata en el escenario, avisa la primera fecha", () => {
    const { side } = run({ sales: -60, spend: 60 }, 20_000_000);
    expect(side.shortfall).not.toBeNull();
    expect(side.daily.find((d) => d.balance < 0)!.date).toBe(side.shortfall!.date);
  });
  it("aun en el escenario, nunca inmoviliza plata que hace falta antes", () => {
    for (const change of [{ sales: -20 }, { spend: 20 }, { cushionDays: 90 }]) {
      const { plan, analysis } = run(change);
      for (const d of liquidSeries(plan, analysis)) expect(d.liquid).toBeGreaterThanOrEqual(0);
    }
  });
});

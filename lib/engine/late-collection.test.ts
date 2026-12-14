import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as XLSX from "xlsx";
import type { Analysis, MarketSnapshot, TreasuryPolicy } from "@/lib/contracts";
import { addDays, isBusinessDay } from "./businessDays";
import { expandRecurrences, parseCalendar } from "./calendar";
import { parseFlow } from "./flow";
import { analyze } from "./cashflow";
import { buildPlan } from "./plan";
import { lateCollection, liquidSeries } from "./guardian";

const feriados = JSON.parse(fs.readFileSync("data/feriados.json", "utf8")) as Record<string, { fecha: string }[]>;
const H = new Set(Object.values(feriados).flat().map((f) => f.fecha));
const ASOF = "2026-12-12";

const sheet = (file: string): unknown[][] => {
  const wb = XLSX.read(fs.readFileSync(file));
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
};
const policy: TreasuryPolicy = {
  cushionDays: 45, allowedInstruments: ["efectivo", "caucion", "fci_mm"], maxCaucionDays: 30,
  maxPerOperation: 150_000, fciMoneyMarketAsset: "PRCPPEB", fciEstimatedTna: 0.28, scenarioMargin: 0.05,
};
const market: MarketSnapshot = {
  fetchedAt: "2026-12-12T13:00:00Z",
  caucion: [1, 7, 14, 30].map((days) => ({ days, dueDate: addDays(ASOF, days), tna: 0.31, minAmount: 100_000 })),
  fallbackTna: 0.3,
  fci: [{ asset: "PRCPPEB", description: "Premier", fciType: "plazo_fijo_pesos", currency: "ARS", operable: true }],
};

function setup(balance = 120_003_500) {
  const cal = parseCalendar(sheet("data/samples/calendario.csv"));
  const flow = parseFlow(sheet("data/samples/flujo.xlsx"));
  const events = expandRecurrences(cal.rows, ASOF, 90, H);
  const analysis = analyze({ asOf: ASOF, startingBalance: balance, events, flow: flow.rows, holidays: H });
  const plan = buildPlan({ analysis, policy, market, maxOperationArs: 150_000, holidays: H, now: "2026-12-12T13:00:00Z" });
  const fci = plan.suggestions.filter((s) => s.instrument === "fci_mm").reduce((a, s) => a + s.amount, 0);
  return { analysis, plan, fci };
}
const base = { fciTna: 0.28, holidays: H, hourBA: 13 };

describe("cobranza atrasada", () => {
  it("sin eventId usa el próximo ingreso y lo corre a un día hábil", () => {
    const { analysis, plan, fci } = setup();
    const r = lateCollection({ ...base, plan, analysis, fciPosition: fci, request: { delayDays: 10 } })!;
    const first = analysis.events.find((e) => e.type === "ingreso" && e.businessDate >= ASOF)!;
    expect(r.event.id).toBe(first.id);
    expect(r.newDate >= addDays(first.businessDate, 10)).toBe(true);
    expect(isBusinessDay(r.newDate, H)).toBe(true);
  });

  it("si el efectivo lo absorbe, no propone nada y está cubierto", () => {
    const { analysis, plan, fci } = setup();
    const r = lateCollection({ ...base, plan, analysis, fciPosition: fci, request: { delayDays: 3 } })!;
    expect(r.covered).toBe(true);
    expect(r.actions).toEqual([]);
    expect(r.firstShortDate).toBeUndefined();
  });

  it("cuando falta efectivo propone rescatar FCI a tiempo, nunca cauciones", () => {
    const cases = [120_003_500, 60_000_000, 40_000_000, 30_000_000].flatMap((balance) => {
    const { analysis, plan } = setup(balance);
    const series = liquidSeries(plan, analysis);
    // Todo lo líquido de hoy está en el FCI: un día de la ventana con menos que eso necesita rescate.
    const fciPosition = series[0].liquid;
    return analysis.events
      .filter((e) => e.type === "ingreso" && e.businessDate >= ASOF)
      .map((ev) => {
        const r = lateCollection({ ...base, plan, analysis, fciPosition, request: { eventId: ev.id, delayDays: 30 } })!;
        const worst = Math.min(...series.filter((p) => p.date >= ev.businessDate && p.date < r.newDate).map((p) => p.liquid - ev.amount));
        return { r, worst, fciPosition, plan };
      })
      .filter(({ worst }) => worst < fciPosition);
    });
    expect(cases.length).toBeGreaterThan(0);
    for (const { r, worst, fciPosition, plan } of cases) {
      expect(r.firstShortDate).toBeDefined();
      expect(r.actions).toHaveLength(1);
      const rescue = r.actions[0];
      expect(rescue.source).toBe("fci_rescate");
      expect(rescue.amount).toBe(Math.min(fciPosition, fciPosition - worst));
      expect(r.shortfall).toBe(Math.max(0, -worst));
      if (rescue.arrivesInTime) expect(rescue.availableOn <= r.firstShortDate!).toBe(true);
      expect(r.covered).toBe(rescue.arrivesInTime && r.shortfall === 0);
      expect(r.untouchedCauciones.length).toBe(plan.ladder.length);
    }
  });

  it("el faltante es lo que no cubre ni el FCI", () => {
    const { analysis, plan } = setup(20_000_000);
    const ev = analysis.events.find((e) => e.concept.startsWith("Cobranza ventas de fiestas"))!;
    const r = lateCollection({ ...base, plan, analysis, fciPosition: 0, request: { eventId: ev.id, delayDays: 30 } })!;
    const series = liquidSeries(plan, analysis);
    const worst = Math.min(...series.filter((p) => p.date >= ev.businessDate && p.date < r.newDate).map((p) => p.liquid - ev.amount));
    expect(r.shortfall).toBe(Math.max(0, -worst));
    expect(r.covered).toBe(r.shortfall === 0);
  });

  it("un id que no es un ingreso futuro devuelve null", () => {
    const { analysis, plan } = setup();
    const egreso = analysis.events.find((e) => e.type === "egreso")!;
    expect(lateCollection({ ...base, plan, analysis, fciPosition: 0, request: { eventId: egreso.id, delayDays: 5 } })).toBeNull();
    const noIngresos: Analysis = { ...analysis, events: analysis.events.filter((e) => e.type === "egreso") };
    expect(lateCollection({ ...base, plan, analysis: noIngresos, fciPosition: 0, request: { delayDays: 5 } })).toBeNull();
  });
});

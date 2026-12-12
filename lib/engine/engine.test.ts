import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as XLSX from "xlsx";
import type { MarketSnapshot, TreasuryPolicy } from "@/lib/contracts";
import { addDays, diffDays, isBusinessDay, nextBusinessDay, prevBusinessDay } from "./businessDays";
import { expandRecurrences, parseAmount, parseCalendar, parseDate } from "./calendar";
import { parseFlow } from "./flow";
import { analyze } from "./cashflow";
import { buildPlan } from "./plan";
import { guard, liquidSeries } from "./guardian";

const feriados = JSON.parse(fs.readFileSync("data/feriados.json", "utf8")) as Record<string, { fecha: string }[]>;
const H = new Set(Object.values(feriados).flat().map((f) => f.fecha));
const ASOF = "2026-12-12"; // sábado

const sheet = (file: string): unknown[][] => {
  const wb = XLSX.read(fs.readFileSync(file));
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
};

const policy: TreasuryPolicy = {
  cushionDays: 45, allowedInstruments: ["efectivo", "caucion", "fci_mm"], maxCaucionDays: 30,
  maxPerOperation: 150_000, fciMoneyMarketAsset: "PRCPPEB", fciEstimatedTna: 0.28, scenarioMargin: 0.05,
};
const market = (tna: number | null): MarketSnapshot => ({
  fetchedAt: "2026-12-12T13:00:00Z",
  caucion: [1, 7, 14, 30].map((days) => ({ days, dueDate: addDays(ASOF, days), tna, minAmount: 100_000 })),
  fallbackTna: 0.3,
  fci: [{ asset: "PRCPPEB", description: "Premier Renta Corto Plazo En Pesos", fciType: "plazo_fijo_pesos", currency: "ARS", operable: true }],
});

function scenario(opts: { balance?: number; pol?: Partial<TreasuryPolicy>; tna?: number | null; max?: number } = {}) {
  const cal = parseCalendar(sheet("data/samples/calendario.csv"));
  const flow = parseFlow(sheet("data/samples/flujo.xlsx"));
  const events = expandRecurrences(cal.rows, ASOF, 90, H);
  const analysis = analyze({ asOf: ASOF, startingBalance: opts.balance ?? 120_003_500, events, flow: flow.rows, holidays: H });
  const pol = { ...policy, ...opts.pol };
  const plan = buildPlan({ analysis, policy: pol, market: market(opts.tna === undefined ? 0.31 : opts.tna), maxOperationArs: opts.max ?? 150_000, holidays: H, now: "2026-12-12T13:00:00Z" });
  return { cal, flow, events, analysis, plan, pol };
}

describe("días hábiles", () => {
  it("fines de semana y feriados", () => {
    expect(isBusinessDay("2026-12-12", H)).toBe(false); // sábado
    expect(isBusinessDay("2026-12-25", H)).toBe(false); // Navidad
    expect(nextBusinessDay("2026-12-24", H)).toBe("2026-12-28");
    expect(prevBusinessDay("2026-12-28", H)).toBe("2026-12-24");
    expect(prevBusinessDay("2027-02-10", H)).toBe("2027-02-05"); // carnaval 8 y 9
  });
});

describe("calendario", () => {
  it("parsea el ejemplo sin errores", () => {
    const { rows, errors } = parseCalendar(sheet("data/samples/calendario.xlsx"));
    expect(errors).toEqual([]);
    expect(rows.length).toBeGreaterThanOrEqual(9);
  });
  it("reporta errores por fila en castellano", () => {
    const { errors } = parseCalendar([
      ["fecha", "concepto", "monto", "tipo", "recurrencia"],
      ["31/02/2027", "X", "100", "egreso", "unica"],
      ["2027-01-10", "Y", "abc", "egreso", "mensual"],
      ["2027-01-10", "Z", "100", "salida", "semanal"],
    ]);
    expect(errors.map((e) => [e.rowNumber, e.column])).toEqual([[1, "fecha"], [2, "monto"], [3, "tipo"], [3, "recurrencia"]]);
  });
  it("faltan columnas", () => {
    expect(parseCalendar([["fecha", "monto"]]).errors[0].message).toMatch(/Faltan columnas/);
  });
  it("formatos de fecha y monto argentinos", () => {
    expect(parseDate("18/12/2026")).toBe("2026-12-18");
    expect(parseDate(46374)).toBe("2026-12-18");
    expect(parseAmount("$ 9.500.000")).toBe(9_500_000);
    expect(parseAmount("9.500.000,60")).toBe(9_500_001);
    expect(parseAmount(7000000)).toBe(7_000_000);
  });
  it("test 7: recurrencias mensual (fin de mes) y quincenal (2 por mes)", () => {
    const rows = parseCalendar([
      ["fecha", "concepto", "monto", "tipo", "recurrencia"],
      ["2027-01-31", "Fin de mes", "1", "egreso", "mensual"],
      ["2027-01-01", "Quincena", "1", "ingreso", "quincenal"],
    ]).rows;
    const ev = expandRecurrences(rows, "2027-01-01", 59, new Set());
    expect(ev.filter((e) => e.concept === "Fin de mes").map((e) => e.date)).toEqual(["2027-01-31", "2027-02-28"]);
    expect(ev.filter((e) => e.concept === "Quincena" && e.date.startsWith("2027-02")).map((e) => e.date)).toEqual(["2027-02-01", "2027-02-16"]);
  });
  it("egreso en día no hábil se adelanta; ingreso se atrasa", () => {
    const { events } = scenario();
    const sueldos = events.find((e) => e.concept === "Sueldos" && e.date === "2027-01-02")!;
    expect(sueldos.businessDate).toBe("2026-12-31");
    const cobranza = events.find((e) => e.type === "ingreso" && !isBusinessDay(e.date, H));
    if (cobranza) expect(cobranza.businessDate > cobranza.date).toBe(true);
  });
});

describe("flujo de caja", () => {
  it("columnas canónicas: ok", () => {
    const f = parseFlow(sheet("data/samples/flujo.xlsx"));
    expect(f.unknownColumns).toEqual([]);
    expect(f.rows).toHaveLength(6);
  });
  it("columnas raras: pide mapeo, y con mapeo parsea", () => {
    const raw = sheet("data/samples/flujo-columnas-raras.xlsx");
    const f = parseFlow(raw);
    expect(f.unknownColumns.length).toBeGreaterThan(0);
    const mapping = Object.fromEntries(
      (raw[0] as string[]).map((h, i) => [h, (["mes", "ingresos", "sueldos", "proveedores", "impuestos", "alquiler", "otros"] as const)[i] ?? "ignorar"]),
    );
    expect(parseFlow(raw, mapping).rows).toHaveLength(6);
  });
});

describe("análisis", () => {
  it("saldo diario consistente y egresos grandes detectados", () => {
    const { analysis } = scenario();
    expect(analysis.daily).toHaveLength(90);
    expect(analysis.daily[89].balance).toBe(120_003_500 + analysis.totals.net);
    expect(analysis.bigOutflows.some((e) => e.concept === "Aguinaldo")).toBe(true);
    expect(analysis.shortfalls).toEqual([]);
  });
});

describe("plan", () => {
  it("test 1: cada caución de reserva vence ≥ 1 día hábil antes del pago que cubre", () => {
    const { plan, analysis } = scenario();
    const reserva = plan.ladder.filter((s) => s.layer === "reserva");
    expect(reserva.length).toBeGreaterThan(0);
    for (const s of reserva) {
      for (const id of s.covers) {
        const ev = analysis.events.find((e) => e.id === id)!;
        expect(s.endDate! <= prevBusinessDay(ev.businessDate, H)).toBe(true);
      }
      expect(isBusinessDay(s.endDate!, H)).toBe(true);
      expect(s.days).toBeGreaterThanOrEqual(1);
      expect(s.days).toBeLessThanOrEqual(30);
    }
  });
  it("tests 2 y 3: con el plan aplicado, el saldo líquido nunca baja del colchón", () => {
    const { plan, analysis, pol } = scenario();
    const cushion = Math.round(pol.cushionDays * analysis.dailyAverageSpend);
    for (const p of liquidSeries(plan, analysis)) expect(p.liquid).toBeGreaterThanOrEqual(cushion);
  });
  it("test 2 bis: con poca plata no invierte lo que hace falta antes", () => {
    const { plan, analysis } = scenario({ balance: 40_000_000 });
    for (const p of liquidSeries(plan, analysis)) {
      const sinPlan = analysis.daily.find((d) => d.date === p.date)!.balance;
      expect(p.liquid).toBeGreaterThanOrEqual(Math.min(0, sinPlan));
    }
    expect(plan.warnings.join(" ")).toMatch(/colchón/);
  });
  it("test 4: ninguna operación supera el tope", () => {
    const { plan } = scenario({ max: 120_000 });
    expect(plan.operations.length).toBeGreaterThan(0);
    for (const o of plan.operations) expect(o.amount!).toBeLessThanOrEqual(120_000);
  });
  it("test 5: tope menor al mínimo de caución → no hay operaciones de caución y hay warning", () => {
    const { plan } = scenario({ max: 50_000 });
    expect(plan.operations.filter((o) => o.kind === "caucion")).toEqual([]);
    expect(plan.warnings.join(" ")).toMatch(/mínimo de caución/);
  });
  it("test 6: con tasa null usa la de referencia y avisa", () => {
    const { plan } = scenario({ tna: null });
    expect(plan.ladder.every((s) => s.tnaSource === "fallback" && s.tna === 0.3)).toBe(true);
    expect(plan.warnings.join(" ")).toMatch(/Tasas de referencia/);
  });
  it("capas, sábado y proyección", () => {
    const { plan } = scenario();
    expect(plan.layers.liquidez + plan.layers.reserva + plan.layers.excedente).toBe(120_003_500);
    expect(plan.suggestions.every((s) => s.startDate === "2026-12-14")).toBe(true);
    expect(plan.warnings.join(" ")).toMatch(/no es día hábil/);
    for (const p of plan.projection) expect(p.pessimistic <= p.base && p.base <= p.optimistic).toBe(true);
    expect(plan.coveredDays).toBeGreaterThan(100);
  });
  it("sin caución permitida: todo líquido / FCI", () => {
    const { plan } = scenario({ pol: { allowedInstruments: ["efectivo", "fci_mm"] } });
    expect(plan.ladder).toEqual([]);
  });
});

describe("guardián", () => {
  it("test 8: imprevisto de $5M mañana → efectivo y luego FCI, nunca cauciones", () => {
    const { plan, analysis } = scenario();
    const fci = plan.suggestions.filter((s) => s.instrument === "fci_mm").reduce((a, s) => a + s.amount, 0);
    const r = guard({ plan, analysis, request: { amount: 5_000_000, date: "2026-12-14" }, fciPosition: fci, fciTna: 0.28, holidays: H, hourBA: 13 });
    expect(r.covered).toBe(true);
    expect(r.actions.map((a) => a.source)).toEqual(r.actions[0].source === "efectivo_t0" ? ["efectivo_t0", "fci_rescate"].slice(0, r.actions.length) : ["fci_rescate"]);
    expect(r.actions.reduce((a, x) => a + x.amount, 0)).toBe(5_000_000);
    expect(r.untouchedCauciones.length).toBe(plan.ladder.length);
    const costs = r.actions.map((a) => a.cost);
    expect([...costs].sort((a, b) => a - b)).toEqual(costs);
  });
  it("imprevisto imposible → no cubierto con faltante", () => {
    const { plan, analysis } = scenario();
    const r = guard({ plan, analysis, request: { amount: 500_000_000, date: "2026-12-14" }, fciPosition: 0, fciTna: 0.28, holidays: H, hourBA: 13 });
    expect(r.covered).toBe(false);
    expect(r.shortfall).toBeGreaterThan(0);
  });
  it("rescate de FCI después del corte llega al día hábil siguiente", () => {
    const { plan, analysis } = scenario();
    const analysisMon = { ...analysis, asOf: "2026-12-14" };
    const r = guard({ plan, analysis: analysisMon, request: { amount: 40_000_000, date: "2026-12-14" }, fciPosition: 40_000_000, fciTna: 0.28, holidays: H, hourBA: 16 });
    const f = r.actions.find((a) => a.source === "fci_rescate");
    expect(f?.availableOn).toBe("2026-12-15");
    expect(f?.arrivesInTime).toBe(false);
  });
});

it("sanity: diffDays", () => expect(diffDays("2026-12-14", "2026-12-21")).toBe(7));

describe("bonos (P2)", async () => {
  const { normalizeYieldCurve } = await import("@/lib/iol/normalize");
  const { bondCandidates, pickBond } = await import("./bonds");
  const curve = normalizeYieldCurve(JSON.parse(fs.readFileSync("data/fixtures/get_yield_curve_ars-fija-soberana.json", "utf8")));

  it("elige la letra de mayor TIR que vence antes del plazo", () => {
    expect(pickBond(curve.points, "2027-02-01", H)?.ticker).toBe("S29E7");
    expect(pickBond(curve.points, "2027-01-10", H)).toBeUndefined();
  });
  it("cada letra vence antes del pago que cubre", () => {
    const { plan, analysis } = scenario();
    const cands = bondCandidates(plan, analysis, curve.points, H);
    expect(cands.length).toBeGreaterThan(0);
    for (const c of cands) {
      expect(c.bond.maturityDate <= c.deadline).toBe(true);
      for (const id of c.covers) {
        const ev = analysis.events.find((e) => e.id === id)!;
        expect(c.deadline < ev.businessDate).toBe(true);
      }
    }
    const bySug = new Map<string, number>();
    for (const c of cands) bySug.set(c.suggestionId, (bySug.get(c.suggestionId) ?? 0) + c.amount);
    for (const [id, total] of bySug) expect(total).toBeLessThanOrEqual(plan.suggestions.find((s) => s.id === id)!.amount);
  });
});

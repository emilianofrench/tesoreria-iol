import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fundStatsFromBars, median, pickSurplusFund, projectPrincipal, type PriceBar } from "./funds";
import type { FundStats } from "@/lib/contracts";

const bars = (asset: string): PriceBar[] =>
  (JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/fixtures", `get_price_history_${asset}.json`), "utf8")) as { bars: PriceBar[] }).bars;

describe("fundStatsFromBars (cuotapartes reales de IOL)", () => {
  it("money market: ~18,8 % TNA, sin caídas", () => {
    const s = fundStatsFromBars(bars("PRCPPEB"))!;
    expect(s.tna).toBeGreaterThan(0.18);
    expect(s.tna).toBeLessThan(0.2);
    expect(s.maxDrawdown).toBe(0);
    expect(s.downDays).toBe(0);
  });

  it("renta fija: rinde más, pero tiene días de baja", () => {
    const mm = fundStatsFromBars(bars("PRCPPEB"))!;
    const rf = fundStatsFromBars(bars("PRPLPEB"))!;
    expect(rf.tna).toBeGreaterThan(mm.tna);
    expect(rf.downDays).toBeGreaterThan(0);
    expect(rf.maxDrawdown).toBeGreaterThan(0);
    expect(rf.volatility).toBeGreaterThan(mm.volatility);
  });

  it("con pocos datos no inventa nada", () => {
    expect(fundStatsFromBars(bars("PRCPPEB").slice(0, 5))).toBeNull();
  });
});

describe("pickSurplusFund", () => {
  const f = (asset: string, tna: number, maxDrawdown: number, fciType: FundStats["fciType"] = "renta_fija_pesos"): FundStats => ({
    asset, description: asset, fciType, from: "2026-09-11", to: "2026-12-11", days: 91, tna, volatility: 0, maxDrawdown, downDays: 0, source: "iol",
  });
  it("elige la mayor TNA entre los que no cayeron más de 1 %", () => {
    expect(pickSurplusFund([f("A", 0.3, 0.05), f("B", 0.23, 0.002), f("C", 0.22, 0), f("MM", 0.4, 0, "plazo_fijo_pesos")])?.asset).toBe("B");
  });
});

describe("projectPrincipal y median", () => {
  it("proyecta 3/6/12 meses con los escenarios ordenados", () => {
    const p = projectPrincipal(1_000_000, { pessimistic: 0.15, base: 0.2, optimistic: 0.25 });
    expect(p.map((x) => x.months)).toEqual([3, 6, 12, 24]);
    expect(p[2].base).toBe(Math.round(1_000_000 * ((1 + 0.2 / 12) ** 12 - 1)));
    for (const x of p) expect(x.pessimistic <= x.base && x.base <= x.optimistic).toBe(true);
  });
  it("mediana ignora ceros", () => {
    expect(median([0.2, 0, 0.18, 0.24])).toBe(0.2);
  });
});

describe("projectStocks (promedio histórico del S&P 500)", () => {
  it("12 meses: base +10 %, pesimista +5 %, optimista +15 %", async () => {
    const { projectStocks } = await import("./funds");
    const p12 = projectStocks(1_000_000).find((x) => x.months === 12)!;
    expect(p12).toEqual({ months: 12, pessimistic: 50_000, base: 100_000, optimistic: 150_000 });
  });
});

describe("stockReturnsArs (S&P 500 en dólares + devaluación)", () => {
  it("10 % en dólares con 20 % de devaluación = 32 % en pesos", async () => {
    const { stockReturnsArs } = await import("./funds");
    const r = stockReturnsArs(0.2);
    expect(r.base).toBeCloseTo(0.32, 6);
    expect(r.pessimistic).toBeCloseTo(0.26, 6);
    expect(r.optimistic).toBeCloseTo(0.38, 6);
  });
});

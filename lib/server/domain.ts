import "server-only";
import { z } from "zod";
import type {
  Analysis, CalendarRow, MarketSnapshot, MonthlyFlowRow, Onboarding, Plan, TreasuryPolicy,
} from "@/lib/contracts";
import { config } from "@/lib/config";
import { getIol } from "@/lib/iol";
import { getHolidays, todayBA, yearsFor } from "@/lib/holidays";
import { expandRecurrences } from "@/lib/engine/calendar";
import { analyze } from "@/lib/engine/cashflow";
import { buildPlan } from "@/lib/engine/plan";
import { fail } from "./http";
import { readJson } from "./store";

export const HORIZON_DAYS = 90;

export const DEFAULT_POLICY: TreasuryPolicy = {
  cushionDays: 45,
  allowedInstruments: ["efectivo", "caucion", "fci_mm"],
  maxCaucionDays: 30,
  maxPerOperation: 150_000,
  fciMoneyMarketAsset: "PRCPPEB",
  fciEstimatedTna: 0.28,
  scenarioMargin: 0.05,
};

export const policySchema = z.object({
  cushionDays: z.number().int().min(0).max(180),
  allowedInstruments: z.array(z.enum(["efectivo", "caucion", "fci_mm", "fci_rf", "bono"])),
  maxCaucionDays: z.number().int().min(1).max(120),
  maxPerOperation: z.number().int().positive(),
  fciMoneyMarketAsset: z.string().min(1).optional(),
  fciEstimatedTna: z.number().min(0).max(5),
  scenarioMargin: z.number().min(0).max(1),
});

export const onboardingSchema = z.object({
  company: z.object({
    name: z.string().trim().min(1, "Falta el nombre de la empresa"),
    cuit: z.string().trim().optional(),
    sector: z.string().trim().optional(),
    declaredCash: z.number().int().min(0),
  }),
  policy: policySchema,
});

export async function requireOnboarding(): Promise<Onboarding> {
  return (await readJson<Onboarding>("onboarding")) ?? fail("MISSING_DATA", "Completá el onboarding primero.");
}

// ── Mercado (cache 5 min) ──
type G = typeof globalThis & { __market?: { at: number; key: string; value: MarketSnapshot } };
const g = globalThis as G;

export async function getMarket(maxCaucionDays: number): Promise<MarketSnapshot> {
  const key = `${maxCaucionDays}-${config.iolMock}`;
  if (g.__market && g.__market.key === key && Date.now() - g.__market.at < 5 * 60_000) return g.__market.value;
  const iol = getIol();
  const terms = [...new Set([1, 7, 14, 30, maxCaucionDays])].sort((a, b) => a - b);
  const [caucion, mm, rf] = await Promise.all([
    Promise.all(terms.map((d) => iol.getCaucionQuote(d))),
    iol.getFciFunds("plazo_fijo_pesos"),
    iol.getFciFunds("renta_fija_pesos").catch(() => []),
  ]);
  const value: MarketSnapshot = {
    fetchedAt: new Date().toISOString(),
    caucion,
    fallbackTna: config.fallbackCaucionTna,
    fci: [...mm, ...rf],
  };
  g.__market = { at: Date.now(), key, value };
  return value;
}

// ── Análisis y plan ──
export async function iolT0(): Promise<number> {
  try {
    return (await getIol().getBalance()).t0;
  } catch {
    return 0; // si IOL no responde, se calcula con la caja declarada
  }
}

export async function computeAnalysis(): Promise<{ analysis: Analysis; onboarding: Onboarding; t0: number; holidays: Set<string> }> {
  const onboarding = await requireOnboarding();
  const calendar = await readJson<{ rows: CalendarRow[] }>("calendar");
  if (!calendar?.rows.length) fail("MISSING_DATA", "Cargá el calendario de pagos primero.");
  const flow = await readJson<{ rows: MonthlyFlowRow[] }>("flow");
  const asOf = todayBA();
  const holidays = await getHolidays(yearsFor(asOf, HORIZON_DAYS));
  const t0 = await iolT0();
  const events = expandRecurrences(calendar!.rows, asOf, HORIZON_DAYS, holidays);
  const analysis = analyze({
    asOf, startingBalance: t0 + onboarding.company.declaredCash, events, flow: flow?.rows ?? null, holidays, horizonDays: HORIZON_DAYS,
  });
  return { analysis, onboarding, t0, holidays };
}

export async function computePlan(): Promise<{ plan: Plan; analysis: Analysis; onboarding: Onboarding }> {
  const { analysis, onboarding, t0, holidays } = await computeAnalysis();
  const market = await getMarket(onboarding.policy.maxCaucionDays);
  const plan = buildPlan({
    analysis, policy: onboarding.policy, market, maxOperationArs: config.maxOperationArs, holidays,
    // En modo simulado no se avisa por saldo real insuficiente: no se mueve plata.
    iolAvailableT0: config.iolMock ? undefined : t0,
  });
  return { plan, analysis, onboarding };
}

import "server-only";
import { z } from "zod";
import type {
  Analysis, CalendarRow, MarketSnapshot, MonthlyFlowRow, Onboarding, Plan, PlanProfile, ScenarioChange, TreasuryPolicy,
} from "@/lib/contracts";
import { pickSurplusFund, stockReturnsArs } from "@/lib/engine/funds";
import { ars } from "@/lib/engine/format";
import { getFundStats, SECTOR_TICKERS } from "./funds";
import { config } from "@/lib/config";
import { getIol } from "@/lib/iol";
import { referenceRates } from "@/lib/iol/reference-rates";
import { getHolidays, todayBA, yearsFor } from "@/lib/holidays";
import { expandRecurrences } from "@/lib/engine/calendar";
import { analyze } from "@/lib/engine/cashflow";
import { buildPlan } from "@/lib/engine/plan";
import { applyScenario } from "@/lib/engine/scenario";
import { fail } from "./http";
import { readJson } from "./store";

export const HORIZON_DAYS = 90;

export const DEFAULT_POLICY: TreasuryPolicy = {
  cushionDays: 45,
  allowedInstruments: ["efectivo", "caucion", "fci_mm", "acciones"],
  sectors: ["energia", "tecnologia"],
  horizonMonths: 12,
  maxCaucionDays: 30,
  maxPerOperation: 150_000,
  fciMoneyMarketAsset: "PRCPPEB",
  fciEstimatedTna: 0.28,
  scenarioMargin: 0.05,
};

export const policySchema = z.object({
  cushionDays: z.number().int().min(0).max(180),
  allowedInstruments: z.array(z.enum(["efectivo", "caucion", "fci_mm", "fci_rf", "bono", "acciones"])),
  maxCaucionDays: z.number().int().min(1).max(120),
  maxPerOperation: z.number().int().positive(),
  fciMoneyMarketAsset: z.string().min(1).optional(),
  fciEstimatedTna: z.number().min(0).max(5),
  scenarioMargin: z.number().min(0).max(1),
  profile: z.enum(["conservador", "rendimiento", "acciones"]).optional(),
  horizonMonths: z.union([z.literal(3), z.literal(6), z.literal(12), z.literal(24)]).optional(),
  sectors: z.array(z.enum(["energia", "bancos", "utilities", "materiales", "tecnologia", "consumo"])).optional(),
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
  const reference = config.iolMock ? await referenceRates() : null;
  const value: MarketSnapshot = {
    fetchedAt: new Date().toISOString(),
    caucion,
    fallbackTna: config.fallbackCaucionTna,
    fci: [...mm, ...rf],
    ...(reference ? { reference } : {}),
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

/** Con `change`, calcula un escenario ("¿y si vendo 20 % menos?") en vez de la situación actual. */
export async function computeAnalysis(change?: ScenarioChange): Promise<{ analysis: Analysis; onboarding: Onboarding; t0: number; holidays: Set<string> }> {
  const saved = await requireOnboarding();
  const onboarding = change ? { ...saved, policy: { ...saved.policy, cushionDays: change.cushionDays } } : saved;
  const calendar = await readJson<{ rows: CalendarRow[] }>("calendar");
  if (!calendar?.rows.length) fail("MISSING_DATA", "Cargá el calendario de pagos primero.");
  const flow = await readJson<{ rows: MonthlyFlowRow[] }>("flow");
  const asOf = todayBA();
  const holidays = await getHolidays(yearsFor(asOf, HORIZON_DAYS));
  const t0 = await iolT0();
  const expanded = expandRecurrences(calendar!.rows, asOf, HORIZON_DAYS, holidays);
  const { events, flow: flowRows } = change ? applyScenario(expanded, flow?.rows ?? null, change) : { events: expanded, flow: flow?.rows ?? null };
  const analysis = analyze({
    asOf, startingBalance: t0 + onboarding.company.declaredCash, events, flow: flowRows, holidays, horizonDays: HORIZON_DAYS,
  });
  return { analysis, onboarding, t0, holidays };
}

/** Todo lo necesario para armar un plan con cualquiera de los dos perfiles (sin guardar nada). */
export async function planContext(change?: ScenarioChange) {
  const { analysis, onboarding, t0, holidays } = await computeAnalysis(change);
  const policy = onboarding.policy;
  const market = await getMarket(policy.maxCaucionDays);
  const funds = await getFundStats(market).catch(() => []);
  const mm = funds.find((f) => f.asset === policy.fciMoneyMarketAsset);
  const surplus = pickSurplusFund(funds);
  const useRf = !!surplus && policy.allowedInstruments.includes("fci_rf");
  // "Más rendimiento": FCI de renta fija para el excedente y/o bonos (LECAP y ON) para los pagos lejanos.
  const canRendimiento = useRf || policy.allowedInstruments.includes("bono");
  // "Con acciones": la app no opera acciones; el plan ejecutable es el mismo que sin acciones.
  const build = (profile: PlanProfile): Plan =>
    buildPlan({
      analysis, market, holidays, maxOperationArs: config.maxOperationArs,
      // En modo simulado no se avisa por saldo real insuficiente: no se mueve plata.
      iolAvailableT0: config.iolMock ? undefined : t0,
      policy,
      // En modo simulado, la TNA real de hoy de los money market (si se pudo leer); si no, la de la cuotaparte.
      fciTna: market.reference?.fciMmTna ?? mm?.tna,
      surplusFund: profile === "rendimiento" && useRf ? { asset: surplus!.asset, name: surplus!.description, tna: surplus!.tna } : undefined,
    });
  return { analysis, onboarding, holidays, funds, mm, surplus, canRendimiento, build, market };
}

export async function computePlan(change?: ScenarioChange): Promise<{ plan: Plan; analysis: Analysis; onboarding: Onboarding }> {
  const ctx = await planContext(change);
  const policy = ctx.onboarding.policy;
  const rend = policy.profile === "rendimiento" || policy.profile === "acciones";
  // En "Más rendimiento" el excedente va a acciones si las eligió y el plan dura un año o más.
  const stocks = rend && policy.allowedInstruments.includes("acciones") && (policy.horizonMonths ?? 12) >= 12;
  const profile = rend && ctx.canRendimiento ? "rendimiento" : "conservador";
  const plan = ctx.build(profile);
  if (stocks) withStocks(plan, policy);
  return { plan, analysis: ctx.analysis, onboarding: ctx.onboarding };
}

/**
 * Plan "Con acciones": el excedente (lo que no hace falta en 90 días) va a acciones/CEDEARs de los sectores elegidos.
 * Una compra por especie (a mercado, por monto), con el tope por operación. Se confirman con el link de IOL.
 */
function withStocks(plan: Plan, policy: TreasuryPolicy): void {
  const excedente = plan.suggestions.filter((s) => s.layer === "excedente");
  const total = excedente.reduce((a, s) => a + s.amount, 0);
  const sectors = policy.sectors?.length ? policy.sectors : (["energia", "tecnologia", "bancos"] as const);
  const picks = sectors.slice(0, 3).map((sec) => SECTOR_TICKERS[sec][0]);
  if (!total || !excedente.length) {
    plan.warnings.push("No hay excedente (todo hace falta para pagos en 90 días): no quedó plata para acciones.");
    return;
  }
  const dropOps = new Set(excedente.map((s) => s.operationId).filter(Boolean));
  plan.operations = plan.operations.filter((o) => !dropOps.has(o.id));
  for (const s of excedente) {
    s.instrument = "acciones";
    s.tna = stockReturnsArs(config.expectedDevaluation).base;
    s.tnaSource = "estimada";
    s.operationId = undefined;
    s.reasonText = `Excedente de ${ars(s.amount)} (no hace falta en 90 días) en acciones/CEDEARs: ${picks.map((p) => p.symbol).join(", ")}. Rendimiento de referencia: promedio histórico del S&P 500 (no es garantía).`;
  }
  const cap = Math.min(policy.maxPerOperation, config.maxOperationArs);
  const each = Math.min(Math.floor(total / picks.length), cap);
  const now = new Date().toISOString();
  for (const p of picks) {
    if (each <= 0) break;
    plan.operations.push({
      id: `op-acc-${p.symbol}`, kind: "stock_buy", amount: each, asset: p.symbol, source: "plan", suggestionId: excedente[0].id,
      status: "proposed", history: [{ at: now, status: "proposed", note: `${p.name}: compra a mercado por monto` }],
    });
  }
  if (each < Math.floor(total / picks.length)) plan.warnings.push(`Hoy se compra ${ars(each)} por especie por el tope por operación (${ars(cap)}).`);
}

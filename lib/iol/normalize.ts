import type { AccessModeValue, CaucionQuote, FciFund, IsoDate, ValidationResult } from "./normalize-types";
import { rawAccessMode, rawBalance, rawCaucionQuote, rawFciFund, rawFixedIncomeSimulation, rawPortfolio, rawValidation, rawYieldCurve, listOf } from "./raw";
import type { BondPoint, BondSimulation } from "@/lib/contracts";
import type { BalanceArs, Portfolio, Position } from "./adapter";
import { IolError } from "./errors";
import type { z } from "zod";

function parse<T extends z.ZodType>(schema: T, data: unknown, tool: string): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new IolError("IOL_REJECTED", `Respuesta inesperada de ${tool}`, { data, issues: r.error.issues });
  }
  return r.data;
}

export const toIsoDate = (s: string): IsoDate => s.slice(0, 10);
const round = (n: number) => Math.round(n);

/** IOL puede informar la tasa en % (32.5) o decimal (0.325): normalizamos a decimal. */
export function normalizeRate(rate: number | null): number | null {
  if (rate === null) return null;
  return rate > 1 ? rate / 100 : rate;
}

export function normalizeAccessMode(data: unknown): AccessModeValue {
  const { mode } = parse(rawAccessMode, data, "get_access_mode");
  const m = mode.toLowerCase();
  if (m.includes("auto")) return "automatic";
  if (m.includes("confirm")) return "confirm";
  if (m.includes("read") || m.includes("lectura")) return "read_only";
  return "unknown";
}

export function normalizeBalance(data: unknown): BalanceArs {
  const b = parse(rawBalance, data, "get_balance").arg_ars;
  return {
    t0: round(b.available.t0),
    t1: round(b.available.t1),
    t2: round(b.available.t2),
    t3: round(b.available.t3),
    availableForWithdrawal: round(b.available_for_withdrawal),
  };
}

export function normalizeCaucionQuote(data: unknown): CaucionQuote {
  const q = parse(rawCaucionQuote, data, "get_caucion_rate");
  return { days: q.days, dueDate: toIsoDate(q.due_date), tna: normalizeRate(q.rate), minAmount: round(q.min_amount) };
}

export function normalizeCaucionQuotes(data: unknown): CaucionQuote[] {
  return parse(listOf(rawCaucionQuote), data, "get_caucion_rates").map((q) => ({
    days: q.days,
    dueDate: toIsoDate(q.due_date),
    tna: normalizeRate(q.rate),
    minAmount: round(q.min_amount),
  }));
}

const FCI_TYPES = ["plazo_fijo_pesos", "renta_fija_pesos", "renta_fija_dolares", "renta_mixta_pesos", "renta_variable_pesos"] as const;

export function normalizeFciFunds(data: unknown): FciFund[] {
  return parse(listOf(rawFciFund), data, "get_fci_funds").flatMap((f) => {
    const fciType = FCI_TYPES.find((t) => t === f.fciType);
    if (!fciType) return [];
    return [{
      asset: f.asset,
      description: f.description,
      fciType,
      currency: f.currency === "USD" ? "USD" : "ARS",
      operable: f.operable,
    } satisfies FciFund];
  });
}

export function normalizePortfolio(data: unknown): Portfolio {
  const p = parse(rawPortfolio, data, "get_portfolio");
  const positions: Position[] = (p.positions ?? []).flatMap((pos) => {
    const asset = pos.symbol ?? pos.asset ?? pos.ticker;
    if (!asset) return [];
    const quantity = pos.quantity ?? 0;
    const valuation = pos.valuation ?? null;
    const unitPrice = pos.last_price ?? pos.price ?? (valuation !== null && quantity > 0 ? valuation / quantity : null);
    return [{ asset, description: pos.description ?? undefined, quantity, valuation: valuation === null ? null : round(valuation), unitPrice }];
  });
  return { totalValuation: round(p.total_valuation ?? 0), positions, raw: data };
}

/** Busca un número por varios nombres posibles (el formato de costos no está publicado). */
function pickNumber(obj: Record<string, unknown>, keys: string[]): number | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return undefined;
}
function pickString(obj: Record<string, unknown>, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v) return v;
  }
  return undefined;
}

export function normalizeValidation(data: unknown, tool: string): ValidationResult {
  const v = parse(rawValidation, data, tool);
  const obj = v as Record<string, unknown>;
  if (v.requires_ddjj) {
    throw new IolError("REQUIRES_DDJJ", "Esta operación requiere aceptar una declaración jurada en IOL.", {
      ddjjUrl: v.ddjj_url ?? null,
      raw: data,
    });
  }
  const fees = pickNumber(obj, ["fees", "total_fees", "commission", "commissions", "costs", "total_costs"]);
  const netAmount = pickNumber(obj, ["net_amount", "net", "total_amount", "amount_to_settle"]);
  const settlement = pickString(obj, ["settlement_date", "settlement", "liquidation_date", "due_date"]);
  const common = {
    fees: fees === undefined ? undefined : round(fees),
    netAmount: netAmount === undefined ? undefined : round(netAmount),
    settlementDate: settlement ? toIsoDate(settlement) : undefined,
    raw: data,
  };
  if (v.confirmation_url) {
    return { flow: "confirmation", confirmationUrl: v.confirmation_url, expiresAt: v.expires_at ?? undefined, ...common };
  }
  if (v.validation_id !== undefined && v.validation_id !== null) {
    return { flow: "standard", validationId: String(v.validation_id), ...common };
  }
  throw new IolError("IOL_REJECTED", `${tool} no devolvió validation_id ni confirmation_url`, data);
}

export function extractOrderId(data: unknown): number | undefined {
  if (!data || typeof data !== "object") return undefined;
  const n = pickNumber(data as Record<string, unknown>, ["order_id", "transaction_id", "id", "operation_id"]);
  return n === undefined ? undefined : Math.trunc(n);
}

export interface YieldCurve {
  curveId: string;
  label: string;
  asOf: string | null;
  settlementDate: IsoDate | null;
  points: (BondPoint & { finalAmount: number | null })[];
}

export function normalizeYieldCurve(data: unknown): YieldCurve {
  const c = parse(rawYieldCurve, data, "get_yield_curve");
  return {
    curveId: c.curve_id,
    label: c.label,
    asOf: c.as_of ?? null,
    settlementDate: c.settlement_date ? toIsoDate(c.settlement_date) : null,
    points: c.points.flatMap((p) => {
      if (!p.maturity_date || p.tir == null || p.dirty_price == null || p.days == null) return [];
      const state = p.state === "fitted" || p.state === "shown" ? p.state : "invalid";
      return [{
        ticker: p.ticker, maturityDate: toIsoDate(p.maturity_date), days: p.days, tir: p.tir, tna: p.tna ?? null,
        dirtyPrice: p.dirty_price, residual: p.residual ?? null, state, finalAmount: p.final_amount ?? null,
      }];
    }),
  };
}

export function normalizeBondSimulation(data: unknown): BondSimulation {
  const s = parse(rawFixedIncomeSimulation, data, "simulate_fixed_income_by_amount");
  return {
    ticker: s.ticker,
    instrumentType: s.instrument_type ?? "BOND",
    settlementDate: toIsoDate(s.settlement_date),
    maturityDate: toIsoDate(s.maturity_date),
    amountInvested: round(s.amount_invested_ars),
    nominals: s.nominals,
    totalToCollect: round(s.total_to_collect),
    gain: round(s.gain),
    gainPct: s.gain_pct,
    tir: s.tir,
    cashFlows: (s.cash_flows ?? []).map((f) => ({ date: toIsoDate(f.date), amount: round(f.cash_flow) })),
  };
}

/** get_price_history → [{date, close}] (la fecha ISO; si solo viene `time`, se convierte). */
export function normalizePriceHistory(data: unknown): { date: string; close: number }[] {
  const obj = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const list = Array.isArray(data) ? data : Array.isArray(obj.bars) ? obj.bars : [];
  return list.flatMap((x: unknown) => {
    if (!x || typeof x !== "object") return [];
    const r = x as Record<string, unknown>;
    const close = Number(r.close);
    const date = typeof r.date === "string" ? r.date.slice(0, 10) : typeof r.time === "number" ? new Date(r.time * 1000).toISOString().slice(0, 10) : "";
    return date && Number.isFinite(close) && close > 0 ? [{ date, close }] : [];
  });
}

/** get_yield_curves → [{id, label}] (formato tolerante: lista directa o dentro de un objeto). */
export function normalizeYieldCurves(data: unknown): { id: string; label: string }[] {
  const obj = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const list = Array.isArray(data) ? data : (Object.values(obj).find(Array.isArray) as unknown[] | undefined) ?? [];
  return list.flatMap((x: unknown) => {
    const r = (x ?? {}) as Record<string, unknown>;
    const id = r.curve_id ?? r.id;
    return typeof id === "string" ? [{ id, label: typeof r.label === "string" ? r.label : id }] : [];
  });
}


import type { IolStatus } from "@/lib/contracts";
import { callIolTool } from "./client";
import type { Activity, IolAdapter } from "./adapter";
import { toIolError } from "./errors";
import {
  extractOrderId, normalizeAccessMode, normalizeBalance, normalizeCaucionQuote, normalizeCaucionQuotes,
  normalizeBondSimulation, normalizeFciFunds, normalizePortfolio, normalizePriceHistory, normalizeValidation, normalizeYieldCurves, normalizeYieldCurve,
} from "./normalize";

const R = (r?: string) => (r && r.trim() ? r.trim().slice(0, 140) : "unspecified");

function toActivities(data: unknown): Activity[] {
  const list = Array.isArray(data)
    ? data
    : data && typeof data === "object"
      ? Object.values(data as Record<string, unknown>).find(Array.isArray)
      : undefined;
  return (list ?? []).filter((x): x is Activity => !!x && typeof x === "object");
}

/** Adaptador real contra el MCP de IOL. Sin topes: los aplica safe.ts. */
export const liveAdapter: IolAdapter = {
  mock: false,

  async getStatus(): Promise<IolStatus> {
    try {
      const [mode, balance] = await Promise.all([
        callIolTool("get_access_mode").then(normalizeAccessMode),
        callIolTool("get_balance").then(normalizeBalance),
      ]);
      return { connected: true, mock: false, accessMode: mode, balance };
    } catch (err) {
      const e = toIolError(err);
      return { connected: false, mock: false, accessMode: "unknown", error: { code: e.code, message: e.message } };
    }
  },

  getBalance: async () => normalizeBalance(await callIolTool("get_balance")),
  getPortfolio: async () => normalizePortfolio(await callIolTool("get_portfolio", { country: "argentina", currency: "ARS" })),
  getCaucionQuote: async (days) =>
    normalizeCaucionQuote(await callIolTool("get_caucion_rate", { days, caucion_type: "colocadora", currency: "ARS" })),
  getCaucionQuotesNext3: async () =>
    normalizeCaucionQuotes(await callIolTool("get_caucion_rates", { caucion_type: "colocadora", currency: "ARS" })),
  getPriceHistory: async (symbol, from, to) =>
    normalizePriceHistory(await callIolTool("get_price_history", { symbol, market: "BCBA", from_date: from, to_date: to })),
  getFciFunds: async (type) => normalizeFciFunds(await callIolTool("get_fci_funds", type ? { fci_type: type } : {})),
  getActivities: async (from, to) =>
    toActivities(await callIolTool("get_activities", { start_date: from ?? null, end_date: to ?? null })),
  getOrderStatus: async (orderId) => callIolTool("get_order_status", { order_id: orderId }),
  getYieldCurves: async () => normalizeYieldCurves(await callIolTool("get_yield_curves")),
  getYieldCurve: async (curveId) => normalizeYieldCurve(await callIolTool("get_yield_curve", { curve_id: curveId })),
  simulateFixedIncome: async (ticker, amount) =>
    normalizeBondSimulation(await callIolTool("simulate_fixed_income_by_amount", { ticker, amount, currency: "ARS" })),

  validateCaucion: async ({ amount, days, rationale }) =>
    normalizeValidation(
      await callIolTool("validate_caucion", { amount, days, caucion_type: "colocadora", currency: "ARS", rationale: R(rationale) }),
      "validate_caucion",
    ),
  validateStockBuy: async (a) =>
    normalizeValidation(
      await callIolTool("validate_order", {
        asset: a.asset, market: "BCBA", side: "buy", type: "market", settlement_term: "t1", amount: a.amount, rationale: R(a.rationale),
      }),
      "validate_order",
    ),
  validateFciSubscription: async ({ asset, amount, rationale }) =>
    normalizeValidation(
      await callIolTool("validate_fci_subscription", { asset, amount, rationale: R(rationale) }),
      "validate_fci_subscription",
    ),
  validateFciRedemption: async ({ asset, quantity, isTotal, rationale }) =>
    normalizeValidation(
      await callIolTool("validate_fci_redemption", {
        asset, quantity: isTotal ? null : (quantity ?? null), is_total: !!isTotal, rationale: R(rationale),
      }),
      "validate_fci_redemption",
    ),

  async placeCaucion({ validationId, amount, days, rationale }) {
    const raw = await callIolTool("place_caucion", {
      validation_id: validationId, amount, days, caucion_type: "colocadora", currency: "ARS", rationale: R(rationale),
    });
    return { orderId: extractOrderId(raw), raw };
  },
  async subscribeFci({ validationId, asset, amount, rationale }) {
    const raw = await callIolTool("subscribe_fci", { validation_id: validationId, asset, amount, rationale: R(rationale) });
    return { orderId: extractOrderId(raw), raw };
  },
  async redeemFci({ validationId, asset, quantity, isTotal, rationale }) {
    const raw = await callIolTool("redeem_fci", {
      validation_id: validationId, asset, quantity: isTotal ? null : (quantity ?? null), is_total: !!isTotal, rationale: R(rationale),
    });
    return { orderId: extractOrderId(raw), raw };
  },
};

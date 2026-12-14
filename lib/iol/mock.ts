import fs from "node:fs";
import path from "node:path";
import type { CaucionQuote, ValidationResult } from "@/lib/contracts";
import type { IolAdapter } from "./adapter";
import { normalizeAccessMode, normalizeBalance, normalizeCaucionQuote, normalizeFciFunds, normalizePriceHistory, normalizeYieldCurve, normalizeYieldCurves } from "./normalize";
import { IolError } from "./errors";
import { caucionReferenceTna, referenceRates } from "./reference-rates";

/**
 * Plan B (IOL_MOCK=true): misma interfaz, respuestas grabadas en data/fixtures/.
 * Las tasas de caución se simulan con una curva anclada en tasas reales del día (FCI money market
 * y plazo fijo, ver reference-rates.ts); si esa fuente no responde, con una curva fija plausible.
 * MOCK_BALANCE_T0 pisa el saldo.
 */
const FIXTURES = path.join(process.cwd(), "data", "fixtures");
function fixture(name: string): unknown {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), "utf8")) as unknown;
}

// Curva fija de respaldo, en línea con las LECAP reales del 11/12 (≈24-25 % TNA a 30 días).
const MOCK_TNA_BY_DAYS = (days: number) => 0.23 + Math.min(days, 30) * 0.0007; // 23,1 %…25,1 % TNA
const DAY = 86_400_000;
const today = () => new Date(Date.now() - 3 * 3_600_000); // aprox. hora de Buenos Aires
const addDays = (n: number) => new Date(today().getTime() + n * DAY).toISOString().slice(0, 10);
const in15m = () => new Date(Date.now() + 15 * 60_000).toISOString();

async function mockQuote(days: number): Promise<CaucionQuote> {
  const base = normalizeCaucionQuote(fixture("get_caucion_rate_7"));
  const ref = await referenceRates();
  return { days, dueDate: addDays(days), tna: ref ? caucionReferenceTna(days, ref) : MOCK_TNA_BY_DAYS(days), minAmount: base.minAmount };
}

function mockConfirmation(kind: string, params: Record<string, unknown>): ValidationResult {
  const id = Math.random().toString(36).slice(2, 10);
  return {
    flow: "confirmation",
    confirmationUrl: `/api/mock/confirmar/${kind}/${id}`, // página propia: simula la de IOL
    expiresAt: in15m(),
    fees: 0,
    settlementDate: addDays(0),
    raw: { mock: true, kind, params },
  };
}

let mockFciQuantity = 0; // cuotapartes "suscriptas" en esta sesión del mock
export const MOCK_FCI_UNIT_PRICE = 100;

export const mockAdapter: IolAdapter = {
  mock: true,
  async getStatus() {
    return { connected: true, mock: true, accessMode: normalizeAccessMode({ mode: "confirm" }), balance: await this.getBalance() };
  },
  async getBalance() {
    const b = normalizeBalance(fixture("get_balance"));
    const override = Number(process.env.MOCK_BALANCE_T0);
    return Number.isFinite(override) && override > 0 ? { ...b, t0: override, availableForWithdrawal: override } : b;
  },
  async getPortfolio() {
    return {
      totalValuation: mockFciQuantity * MOCK_FCI_UNIT_PRICE,
      positions: mockFciQuantity > 0
        ? [{ asset: process.env.MOCK_FCI_ASSET || "PRCPPEB", quantity: mockFciQuantity, valuation: mockFciQuantity * MOCK_FCI_UNIT_PRICE, unitPrice: MOCK_FCI_UNIT_PRICE }]
        : [],
      raw: { mock: true },
    };
  },
  getCaucionQuote: (days) => mockQuote(days),
  getCaucionQuotesNext3: () => Promise.all([1, 2, 3].map(mockQuote)),
  getFciFunds: async (type) => {
    const mm = normalizeFciFunds(fixture("get_fci_funds_plazo_fijo_pesos"));
    const rf = normalizeFciFunds(fixture("get_fci_funds_renta_fija_pesos"));
    return !type ? [...mm, ...rf] : type === "plazo_fijo_pesos" ? mm : type === "renta_fija_pesos" ? rf : [];
  },
  // Cuotapartes reales grabadas de IOL (11/09–11/12/2026); sin fixture → sin datos.
  getPriceHistory: async (symbol) => {
    try {
      return normalizePriceHistory(fixture(`get_price_history_${symbol}`));
    } catch {
      return [];
    }
  },
  getActivities: async () => [],
  getOrderStatus: async (orderId) => ({ mock: true, order_id: orderId, status: "executed" }),
  getYieldCurves: async () => {
    try {
      return normalizeYieldCurves(fixture("get_yield_curves"));
    } catch {
      return [{ id: "ars-fija-soberana", label: "Pesos · tasa fija · soberana" }];
    }
  },
  getYieldCurve: async (curveId) => normalizeYieldCurve(fixture(`get_yield_curve_${curveId}`)),
  /** Reproduce la cuenta de IOL con la curva grabada: nominales = monto / precio; cobro = nominales × final/100. */
  async simulateFixedIncome(ticker, amount) {
    const curve = normalizeYieldCurve(fixture("get_yield_curve_ars-fija-soberana"));
    const p = curve.points.find((x) => x.ticker === ticker);
    if (!p || p.finalAmount === null) throw new IolError("IOL_REJECTED", `Mock: no hay datos para simular ${ticker}`);
    const nominals = Math.floor(amount / (p.dirtyPrice / 100));
    const invested = Math.round((nominals * p.dirtyPrice) / 100);
    const total = Math.round((nominals * p.finalAmount) / 100);
    return {
      ticker, instrumentType: "BILL", settlementDate: curve.settlementDate ?? addDays(1), maturityDate: p.maturityDate,
      amountInvested: invested, nominals, totalToCollect: total, gain: total - invested, gainPct: (total - invested) / invested, tir: p.tir,
      cashFlows: [{ date: p.maturityDate, amount: total }],
    };
  },

  validateCaucion: async (a) => mockConfirmation("caucion", { ...a }),
  validateFciSubscription: async (a) => mockConfirmation("fci-suscripcion", { ...a }),
  validateStockBuy: async (a) => mockConfirmation("accion", { ...a }),
  validateFciRedemption: async (a) => mockConfirmation("fci-rescate", { ...a }),
  placeCaucion: async (a) => ({ orderId: Date.now() % 1e9, raw: { mock: true, ...a } }),
  subscribeFci: async (a) => {
    mockFciQuantity += a.amount / MOCK_FCI_UNIT_PRICE;
    return { orderId: Date.now() % 1e9, raw: { mock: true, ...a } };
  },
  redeemFci: async (a) => {
    mockFciQuantity = a.isTotal ? 0 : Math.max(0, mockFciQuantity - (a.quantity ?? 0));
    return { orderId: Date.now() % 1e9, raw: { mock: true, ...a } };
  },
};

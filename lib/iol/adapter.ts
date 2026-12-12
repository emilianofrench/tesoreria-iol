import type { Ars, BondSimulation, CaucionQuote, FciFund, IolStatus, ValidationResult } from "@/lib/contracts";
import type { YieldCurve } from "./normalize";
export type { YieldCurve } from "./normalize";

/** Interfaz única hacia IOL. La UI y el motor SOLO hablan con esto. */

export interface BalanceArs {
  t0: Ars;
  t1: Ars;
  t2: Ars;
  t3: Ars;
  availableForWithdrawal: Ars;
}

export interface Position {
  asset: string;
  description?: string;
  quantity: number;          // cuotapartes / nominales
  valuation: Ars | null;     // valuación total en ARS
  unitPrice: number | null;  // valuation / quantity si se puede calcular
}

export interface Portfolio {
  totalValuation: Ars;
  positions: Position[];
  raw: unknown;
}

export type FciType = FciFund["fciType"];

export interface CaucionArgs {
  amount: Ars;
  days: number;
  rationale?: string;        // motivo del USUARIO; si no hay, "unspecified"
}

export interface FciSubscriptionArgs {
  asset: string;
  amount: Ars;
  rationale?: string;
}

export interface FciRedemptionArgs {
  asset: string;
  quantity?: number;         // cuotapartes
  isTotal?: boolean;
  /** Monto estimado en ARS del rescate: obligatorio para aplicar el tope. */
  estimatedArs: Ars;
  rationale?: string;
}

/** Compra de acción/CEDEAR en BCBA, a mercado y por monto en pesos. Solo se valida: se confirma con el link de IOL. */
export interface StockBuyArgs {
  asset: string;
  amount: Ars;
  rationale?: string;
}

export interface ExecutionResult {
  orderId?: number;
  raw: unknown;
}

/** Formato de get_activities todavía no observado: se devuelve crudo. */
export type Activity = Record<string, unknown>;

export interface IolAdapter {
  readonly mock: boolean;
  getStatus(): Promise<IolStatus>;
  getBalance(): Promise<BalanceArs>;
  getPortfolio(): Promise<Portfolio>;
  getCaucionQuote(days: number): Promise<CaucionQuote>;
  getCaucionQuotesNext3(): Promise<CaucionQuote[]>;
  getFciFunds(type?: FciType): Promise<FciFund[]>;
  getActivities(from?: string, to?: string): Promise<Activity[]>;
  getOrderStatus(orderId: number): Promise<unknown>;
  /** Bonos (P2), solo lectura: curva de rendimientos y simulación por monto (no opera). */
  getYieldCurve(curveId: string): Promise<YieldCurve>;
  /** get_yield_curves: las curvas que ajusta IOL ({id, label}). */
  getYieldCurves(): Promise<{ id: string; label: string }[]>;
  simulateFixedIncome(ticker: string, amount: Ars): Promise<BondSimulation>;
  /** Cuotaparte/precio de cierre diario (get_price_history, BCBA). Lectura. */
  getPriceHistory(symbol: string, from: string, to: string): Promise<{ date: string; close: number }[]>;

  validateCaucion(args: CaucionArgs): Promise<ValidationResult>;
  validateFciSubscription(args: FciSubscriptionArgs): Promise<ValidationResult>;
  validateFciRedemption(args: FciRedemptionArgs): Promise<ValidationResult>;
  /** validate_order (compra). Nunca se llama a place_order: en modo Confirmar devuelve el link. */
  validateStockBuy(args: StockBuyArgs): Promise<ValidationResult>;

  /** Solo modo automático (flujo estándar con validationId). */
  placeCaucion(args: CaucionArgs & { validationId: string }): Promise<ExecutionResult>;
  subscribeFci(args: FciSubscriptionArgs & { validationId: string }): Promise<ExecutionResult>;
  redeemFci(args: FciRedemptionArgs & { validationId: string }): Promise<ExecutionResult>;
}

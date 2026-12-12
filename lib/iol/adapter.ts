import type { Ars, CaucionQuote, FciFund, IolStatus, ValidationResult } from "@/lib/contracts";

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

  validateCaucion(args: CaucionArgs): Promise<ValidationResult>;
  validateFciSubscription(args: FciSubscriptionArgs): Promise<ValidationResult>;
  validateFciRedemption(args: FciRedemptionArgs): Promise<ValidationResult>;

  /** Solo modo automático (flujo estándar con validationId). */
  placeCaucion(args: CaucionArgs & { validationId: string }): Promise<ExecutionResult>;
  subscribeFci(args: FciSubscriptionArgs & { validationId: string }): Promise<ExecutionResult>;
  redeemFci(args: FciRedemptionArgs & { validationId: string }): Promise<ExecutionResult>;
}

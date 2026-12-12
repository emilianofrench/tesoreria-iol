import { z } from "zod";

/**
 * Esquemas de las respuestas CRUDAS de IOL (ver docs/iol-tools.md).
 * Son laxos (looseObject) a propósito: IOL no publica el formato y puede agregar campos.
 */

const terms = z.looseObject({
  t0: z.number(),
  t1: z.number(),
  t2: z.number(),
  t3: z.number(),
});

export const rawBalanceBucket = z.looseObject({
  totals: terms,
  available: terms,
  committed: terms,
  available_for_withdrawal: z.number(),
});

export const rawBalance = z.looseObject({
  arg_ars: rawBalanceBucket,
  arg_usd: rawBalanceBucket.nullish(),
  eeuu_usd: rawBalanceBucket.nullish(),
});

export const rawAccessMode = z.looseObject({
  mode: z.string(),
  saved_mode: z.string().nullish(),
});

export const rawCaucionQuote = z.looseObject({
  days: z.number(),
  due_date: z.string(),
  rate: z.number().nullable(),
  min_amount: z.number(),
});

/** Las listas vienen envueltas en { result: [...] }; aceptamos también el array pelado. */
export function listOf<T extends z.ZodType>(item: T) {
  return z.union([z.looseObject({ result: z.array(item) }).transform((o) => o.result), z.array(item)]);
}

export const rawFciFund = z.looseObject({
  asset: z.string(),
  description: z.string(),
  fciType: z.string(),
  market: z.string().nullish(),
  currency: z.string(),
  operable: z.boolean(),
});

/** Forma de positions[] todavía no observada (cuenta sin tenencias): se tipa lo mínimo. */
export const rawPosition = z.looseObject({
  symbol: z.string().nullish(),
  asset: z.string().nullish(),
  ticker: z.string().nullish(),
  description: z.string().nullish(),
  quantity: z.number().nullish(),
  valuation: z.number().nullish(),
  last_price: z.number().nullish(),
  price: z.number().nullish(),
});

export const rawPortfolio = z.looseObject({
  currency: z.string(),
  available_balance: z.number().nullish(),
  total_valuation: z.number().nullish(),
  positions: z.array(rawPosition).nullish(),
});

/** validate_*: exactamente uno de los dos flujos (o requires_ddjj). */
export const rawValidation = z.looseObject({
  validation_id: z.union([z.string(), z.number()]).nullish(),
  confirmation_url: z.string().nullish(),
  expires_at: z.string().nullish(),
  expires_in: z.number().nullish(),
  requires_ddjj: z.boolean().nullish(),
  ddjj_url: z.string().nullish(),
});

export type RawPosition = z.infer<typeof rawPosition>;

export const rawCurvePoint = z.looseObject({
  ticker: z.string(),
  state: z.string(),
  days: z.number().nullish(),
  maturity_date: z.string().nullish(),
  dirty_price: z.number().nullish(),
  final_amount: z.number().nullish(),
  tir: z.number().nullish(),
  tna: z.number().nullish(),
  residual: z.number().nullish(),
});

export const rawYieldCurve = z.looseObject({
  curve_id: z.string(),
  label: z.string(),
  as_of: z.string().nullish(),
  settlement_date: z.string().nullish(),
  points: z.array(rawCurvePoint),
});

export const rawFixedIncomeSimulation = z.looseObject({
  ticker: z.string(),
  instrument_type: z.string().nullish(),
  settlement_date: z.string(),
  maturity_date: z.string(),
  amount_invested_ars: z.number(),
  nominals: z.number(),
  total_to_collect: z.number(),
  gain: z.number(),
  gain_pct: z.number(),
  tir: z.number(),
  cash_flows: z.array(z.looseObject({ date: z.string(), cash_flow: z.number() })).nullish(),
});

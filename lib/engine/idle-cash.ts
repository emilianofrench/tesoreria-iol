import type { Ars } from "@/lib/contracts";

/** Datos que carga el visitante en /calculadora. */
export interface IdleCashInput {
  balance: Ars;        // saldo promedio sin invertir
  monthlySpend: Ars;   // gasto mensual de la empresa
  daysAtHand: number;  // días de gasto que quiere dejar quietos en la cuenta
}

export interface IdleCashResult {
  kept: Ars;             // lo que queda a mano
  idle: Ars;             // lo que podría estar rindiendo
  perDay: Ars;
  perMonth: Ars;         // 30 días
  perYear: Ars;          // 365 días
  spendDays: number | null; // a cuántos días de gasto equivale lo de un año
}

export const IDLE_CASH_DEFAULTS: IdleCashInput = { balance: 120_000_000, monthlySpend: 23_000_000, daysAtHand: 15 };
export const MAX_AMOUNT = 100_000_000_000;
export const MAX_DAYS_AT_HAND = 60;

/** Lo que deja de ganar la caja quieta a una TNA dada: interés simple, sin reinvertir ni descontar impuestos. */
export function idleCash({ balance, monthlySpend, daysAtHand }: IdleCashInput, tna: number): IdleCashResult {
  const kept = Math.min(balance, Math.round((monthlySpend / 30) * daysAtHand));
  const idle = balance - kept;
  const daily = (idle * tna) / 365;
  return {
    kept,
    idle,
    perDay: Math.round(daily),
    perMonth: Math.round(daily * 30),
    perYear: Math.round(daily * 365),
    spendDays: monthlySpend > 0 ? Math.round((daily * 365) / (monthlySpend / 30)) : null,
  };
}

/** Los montos viajan en el hash del link (#saldo=…): el navegador no lo manda al servidor. */
export function toHash(i: IdleCashInput): string {
  return `#${new URLSearchParams({ saldo: String(i.balance), gasto: String(i.monthlySpend), dias: String(i.daysAtHand) })}`;
}

/** Lee el hash de un link compartido; ignora lo que falte o no sea un número válido. */
export function fromHash(hash: string): Partial<IdleCashInput> {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const read = (key: string, max: number) => {
    const raw = p.get(key);
    return raw && /^\d{1,15}$/.test(raw) ? Math.min(Number(raw), max) : undefined;
  };
  const out: Partial<IdleCashInput> = {};
  const balance = read("saldo", MAX_AMOUNT);
  const monthlySpend = read("gasto", MAX_AMOUNT);
  const daysAtHand = read("dias", MAX_DAYS_AT_HAND);
  if (balance !== undefined) out.balance = balance;
  if (monthlySpend !== undefined) out.monthlySpend = monthlySpend;
  if (daysAtHand !== undefined) out.daysAtHand = daysAtHand;
  return out;
}

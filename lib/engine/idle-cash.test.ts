import { describe, expect, it } from "vitest";
import { fromHash, idleCash, MAX_AMOUNT, MAX_DAYS_AT_HAND, toHash } from "./idle-cash";

describe("idleCash", () => {
  it("calcula interés simple sobre toda la caja si no se deja nada a mano", () => {
    const r = idleCash({ balance: 120_000_000, monthlySpend: 23_000_000, daysAtHand: 0 }, 0.202);
    expect(r).toMatchObject({ kept: 0, idle: 120_000_000, perDay: 66_411, perMonth: 1_992_329, perYear: 24_240_000 });
    expect(r.spendDays).toBe(32);
  });

  it("descuenta los días de gasto que quedan a mano", () => {
    const r = idleCash({ balance: 100_000_000, monthlySpend: 30_000_000, daysAtHand: 10 }, 0.365);
    expect(r).toMatchObject({ kept: 10_000_000, idle: 90_000_000, perDay: 90_000 });
  });

  it("si la caja no cubre esos días, no hay nada parado", () => {
    const r = idleCash({ balance: 5_000_000, monthlySpend: 30_000_000, daysAtHand: 30 }, 0.2);
    expect(r).toMatchObject({ kept: 5_000_000, idle: 0, perDay: 0, perYear: 0 });
  });

  it("sin gasto mensual no divide por cero", () => {
    const r = idleCash({ balance: 1_000_000, monthlySpend: 0, daysAtHand: 15 }, 0.2);
    expect(r.idle).toBe(1_000_000);
    expect(r.spendDays).toBeNull();
  });
});

describe("link para compartir", () => {
  it("ida y vuelta", () => {
    const i = { balance: 45_000_000, monthlySpend: 9_000_000, daysAtHand: 0 };
    expect(fromHash(toHash(i))).toEqual(i);
  });

  it("ignora valores inválidos y recorta los que se pasan", () => {
    expect(fromHash("#saldo=-5&gasto=abc&dias=")).toEqual({});
    expect(fromHash("")).toEqual({});
    expect(fromHash("#saldo=999999999999999&dias=400")).toEqual({ balance: MAX_AMOUNT, daysAtHand: MAX_DAYS_AT_HAND });
  });
});

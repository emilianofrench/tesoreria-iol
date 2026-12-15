import { describe, expect, it } from "vitest";
import { detectIntent, parseAmount, parseDate } from "./intents";

const TODAY = "2026-12-15"; // martes

describe("chat en inglés", () => {
  it.each([
    ["What if I have to pay $5M on Monday?", { kind: "guardian", amount: 5_000_000, date: "2026-12-21" }],
    ["What if the customer pays me 15 days late?", { kind: "late", delayDays: 15 }],
    ["What if I sell 20% less?", { kind: "scenario", change: { sales: -20 } }],
    ["How am I doing?", { kind: "summary" }],
    ["How much will I earn?", { kind: "projection" }],
    ["Show me the repo ladder", { kind: "ladder" }],
    ["Explain the plan", { kind: "explain" }],
    ["start over", { kind: "reset" }],
  ])("%s", (text, intent) => expect(detectIntent(text, TODAY)).toEqual(intent));

  it("lee un pago escrito en inglés", () => {
    expect(detectIntent("add rent, 2 million, every month", TODAY)).toEqual({ kind: "payments", draft: { fecha: "", concepto: "Rent", monto: 2_000_000, tipo: "egreso", recurrencia: "mensual" } });
    expect(detectIntent("Add supplier A 1,500,000 tomorrow", TODAY)).toMatchObject({ draft: { fecha: "2026-12-16", concepto: "Supplier A", monto: 1_500_000 } });
    expect(detectIntent("add payroll $ 11M every 5th", TODAY)).toMatchObject({ draft: { fecha: "2027-01-05", concepto: "Payroll", monto: 11_000_000, recurrencia: "mensual" } });
  });

  it("montos con los dos formatos", () => {
    expect(parseAmount("$1,500,000")).toBe(1_500_000);
    expect(parseAmount("$ 1.500.000")).toBe(1_500_000);
    expect(parseAmount("1.5M")).toBe(1_500_000);
    expect(parseAmount("1,5 millones")).toBe(1_500_000);
    expect(parseAmount("300 thousand")).toBe(300_000);
    expect(parseDate("day after tomorrow", TODAY)).toBe("2026-12-17");
  });

  it("el español sigue igual", () => {
    expect(detectIntent("explicame el plan", TODAY).kind).toBe("explain");
    expect(detectIntent("¿y si el lunes tengo que pagar $5 M?", TODAY)).toEqual({ kind: "guardian", amount: 5_000_000, date: "2026-12-21" });
  });
});

import { describe, expect, it } from "vitest";
import { detectIntent, parseAmount, parseDate } from "./intents";

const SAT = "2026-12-12"; // sábado

describe("intents del chat (sin LLM)", () => {
  it("lee montos en distintas formas", () => {
    expect(parseAmount("hay que pagar $5 M")).toBe(5_000_000);
    expect(parseAmount("5 millones")).toBe(5_000_000);
    expect(parseAmount("1,5M de aguinaldo")).toBe(1_500_000);
    expect(parseAmount("$ 8.000.000")).toBe(8_000_000);
    expect(parseAmount("500 mil")).toBe(500_000);
    expect(parseAmount("el 20/12 pago $8 M")).toBe(8_000_000);
    expect(parseAmount("cuantos dias tengo")).toBeUndefined();
  });

  it("lee fechas relativas a hoy", () => {
    expect(parseDate("el lunes", SAT)).toBe("2026-12-14");
    expect(parseDate("mañana", SAT)).toBe("2026-12-13");
    expect(parseDate("el 20/12", SAT)).toBe("2026-12-20");
    expect(parseDate("el 5/1", SAT)).toBe("2027-01-05");
    expect(parseDate("el sábado", SAT)).toBe("2026-12-19");
    expect(parseDate("sin fecha", SAT)).toBeUndefined();
  });

  it("detecta el imprevisto del guion con monto y fecha", () => {
    expect(detectIntent("El lunes hay que pagar $5 M", SAT)).toEqual({ kind: "guardian", amount: 5_000_000, date: "2026-12-14" });
    expect(detectIntent("¿Y si el 20/12 tengo que pagar $8 M?", SAT)).toEqual({ kind: "guardian", amount: 8_000_000, date: "2026-12-20" });
  });

  it("detecta las otras consultas", () => {
    expect(detectIntent("¿Cuántos días tengo cubiertos?", SAT).kind).toBe("summary");
    expect(detectIntent("¿Me conviene una LECAP?", SAT).kind).toBe("bonds");
    expect(detectIntent("mostrame la escalera", SAT).kind).toBe("ladder");
    expect(detectIntent("qué hago hoy", SAT).kind).toBe("operations");
    expect(detectIntent("cuánto voy a ganar", SAT).kind).toBe("projection");
    expect(detectIntent("hola", SAT).kind).toBe("help");
  });

  it("detecta la demo completa y empezar de cero", () => {
    expect(detectIntent("Ver la demo completa", SAT).kind).toBe("demo");
    expect(detectIntent("quiero probar con un ejemplo", SAT).kind).toBe("demo");
    expect(detectIntent("Empezar de cero", SAT).kind).toBe("reset");
    expect(detectIntent("borrá todo", SAT).kind).toBe("reset");
    expect(detectIntent("Configurar mi empresa", SAT).kind).toBe("policy");
  });
});

describe("cobranza atrasada", () => {
  it("detecta la intención y el atraso", () => {
    expect(detectIntent("¿Y si me pagan tarde?", "2026-12-14")).toEqual({ kind: "late", delayDays: undefined });
    expect(detectIntent("y si el cliente A me paga 2 semanas tarde", "2026-12-14")).toEqual({ kind: "late", delayDays: 14 });
    expect(detectIntent("se atrasa la cobranza 10 días", "2026-12-14")).toEqual({ kind: "late", delayDays: 10 });
    expect(detectIntent("no me pagan por un mes", "2026-12-14")).toEqual({ kind: "late", delayDays: 30 });
    expect(detectIntent("mañana tengo que pagar $5 M", "2026-12-14").kind).toBe("guardian");
  });
});

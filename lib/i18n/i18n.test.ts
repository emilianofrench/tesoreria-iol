import { describe, expect, it } from "vitest";
import { en } from "./en";
import { createTranslator, localize } from "./translate";

const { translate, render } = createTranslator(en);
const slots = (s: string) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join();

describe("inglés", () => {
  it("cada traducción usa los mismos datos que el original", () => {
    const bad = Object.entries(en).filter(([es, e]) => slots(es) !== slots(e));
    expect(bad).toEqual([]);
  });
  it("traduce textos exactos y deja igual lo que no conoce", () => {
    expect(translate("Armar el plan")).toBe("Build the plan");
    expect(translate(" días ")).toBe(" days ");
    expect(translate("Ferretería López")).toBe("Ferretería López");
    expect(translate("$ 5.000")).toBe("$ 5.000");
  });
  it("traduce mensajes que el servidor manda ya armados, con números y fechas en formato inglés", () => {
    expect(translate("Caución a 14 días que vence el 29/12, antes de Sueldos (02/01).")).toBe("14-day repo maturing on Dec 29, before Payroll (Jan 2).");
    expect(translate("Falta plata el 18/12 ($ 1.234.567): no se invierte nada que haga falta antes.")).toBe("You run short on Dec 18 (AR$ 1,234,567): nothing needed earlier is invested.");
    expect(translate("Cubierto: efectivo $ 3.500 + rescate FCI $ 4.996.500. Las cauciones no se tocan.")).toBe("Covered: cash AR$ 3,500 + fund redemption AR$ 4,996,500. The repos are left untouched.");
  });
  it("traduce oraciones pegadas, una por una", () => {
    expect(translate("Colchón de 45 días de gasto ($ 34.000.000) en efectivo. Hoy se ejecuta un tramo de $ 150.000 por el tope por operación ($ 150.000).")).toBe(
      "Cushion of 45 days of expenses (AR$ 34,000,000) in cash. A part of AR$ 150,000 runs today because of the limit per order (AR$ 150,000).",
    );
  });
  it("traduce listas de conceptos y nombres con su monto", () => {
    expect(translate("Caución a 2 días que vence el 17/12, antes de Aguinaldo, Impuestos (IVA + IIBB) (18/12). Hoy no es día hábil: las operaciones se liquidan el 17/12.")).toBe(
      "2-day repo maturing on Dec 17, before Year-end bonus, Taxes (VAT + gross income) (Dec 18). Today is not a business day: orders settle on Dec 17.",
    );
    expect(translate("Pagar Impuestos (IVA + IIBB): $ 2.500.000")).toBe("Pay Taxes (VAT + gross income): AR$ 2,500,000");
    expect(translate("Sueldos ($ 11.000.000)")).toBe("Payroll (AR$ 11,000,000)");
  });
  it("arma plantillas y traduce también sus datos", () => {
    expect(render("Usar el plan {0}", ["Prudente"])).toBe("Use the Cautious plan");
  });
  it("localiza sin romper lo que ya está en inglés", () => {
    expect(localize("$ 1.234.567 y 20,2 % el 18/12/2026")).toBe("AR$ 1,234,567 y 20.2% el Dec 18, 2026");
    expect(localize("AR$ 1,234,567 · 20.2%")).toBe("AR$ 1,234,567 · 20.2%");
  });
});

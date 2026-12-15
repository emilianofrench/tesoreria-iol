import { describe, expect, it } from "vitest";
import { detectIntent } from "./intents";
import { readPayment } from "./payment-text";

const TUE = "2026-12-15"; // martes
const read = (t: string) => readPayment(t, TUE);

describe("leer un pago escrito en el chat", () => {
  it("entiende concepto, monto, día del mes y recurrencia", () => {
    expect(read("agregá alquiler, 2 millones, todos los 5")).toEqual({ fecha: "2027-01-05", concepto: "Alquiler", monto: 2_000_000, tipo: "egreso", recurrencia: "mensual" });
    expect(read("Agregame un pago de sueldos de $11.000.000 el 5 de cada mes")).toEqual({ fecha: "2027-01-05", concepto: "Sueldos", monto: 11_000_000, tipo: "egreso", recurrencia: "mensual" });
    expect(read("sumá monotributo 80 mil los días 20")).toEqual({ fecha: "2026-12-20", concepto: "Monotributo", monto: 80_000, tipo: "egreso", recurrencia: "mensual" });
  });

  it("entiende fechas sueltas, con mes y relativas", () => {
    expect(read("anotá aguinaldo 9,5 M el 18/12")).toMatchObject({ fecha: "2026-12-18", concepto: "Aguinaldo", monto: 9_500_000, recurrencia: "unica" });
    expect(read("cargá seguro $ 450.000 el 3 de febrero")).toMatchObject({ fecha: "2027-02-03", concepto: "Seguro", monto: 450_000, recurrencia: "unica" });
    expect(read("agregá flete 300 mil mañana")).toMatchObject({ fecha: "2026-12-16", concepto: "Flete", monto: 300_000 });
    expect(read("agregá contador 400000 pesos el 20")).toMatchObject({ fecha: "2026-12-20", concepto: "Contador", monto: 400_000 });
  });

  it("no confunde el monto con el día", () => {
    expect(read("agregá los 11 millones de sueldos el 5")).toMatchObject({ fecha: "2027-01-05", concepto: "Sueldos", monto: 11_000_000, recurrencia: "unica" });
  });

  it("reconoce cobranzas y quincenas", () => {
    expect(read("agregá una cobranza del cliente A por $8 M el 15/1")).toEqual({ fecha: "2027-01-15", concepto: "Cliente A", monto: 8_000_000, tipo: "ingreso", recurrencia: "unica" });
    expect(read("agregá jornales 1,2M cada quincena desde el 20/12")).toEqual({ fecha: "2026-12-20", concepto: "Jornales", monto: 1_200_000, tipo: "egreso", recurrencia: "quincenal" });
  });

  it("deja vacío lo que falta, sin inventar", () => {
    expect(read("agregá alquiler 2 millones")).toMatchObject({ fecha: "", concepto: "Alquiler", monto: 2_000_000 });
    expect(read("agregar un pago")).toMatchObject({ fecha: "", concepto: "", monto: 0 });
    expect(read("agregá luz 90 mil el 45/13")).toMatchObject({ fecha: "" });
  });
});

describe("intenciones de pagos y calendario", () => {
  const kind = (t: string) => detectIntent(t, TUE).kind;
  it("separa sumar un pago de un imprevisto", () => {
    expect(kind("agregá alquiler, 2 millones, todos los 5")).toBe("payments");
    expect(kind("editar mis pagos")).toBe("payments");
    expect(kind("quiero cargar los pagos a mano")).toBe("payments");
    expect(kind("mañana tengo que pagar $5 M")).toBe("guardian");
    expect(kind("sumá un pago imprevisto de $5 M mañana")).toBe("guardian");
    expect(kind("¿y si se atrasa el pago del cliente?")).toBe("late");
    expect(kind("¿cuánto suman las cauciones?")).not.toBe("payments");
  });
  it("lleva los vencimientos al calendario", () => {
    expect(kind("pasame los vencimientos a Google Calendar")).toBe("ics");
    expect(kind("exportar a mi calendario")).toBe("ics");
    expect(kind("exportar el plan")).toBe("pdf");
    expect(kind("mostrame los vencimientos")).toBe("ladder");
  });
});

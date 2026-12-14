import { describe, expect, it } from "vitest";
import { caucionReferenceTna, referenceFromData } from "./reference-rates";

const fund = (fondo: string, fecha: string, vcp: number, patrimonio = 5e11) => ({ fondo, fecha, vcp, patrimonio });
// 5 fondos grandes que rinden ~20 % TNA en un día, uno en dólares y uno chico (se descartan).
const names = ["A", "B", "C", "D", "E"];
const penultimo = [...names.map((n) => fund(n, "2026-12-10", 1000)), fund("X Dólares", "2026-12-10", 1000), fund("Chico", "2026-12-10", 1000, 1e9)];
const ultimo = [
  ...names.map((n, i) => fund(n, "2026-12-11", 1000 * (1 + (0.19 + i * 0.005) / 365))),
  fund("X Dólares", "2026-12-11", 1001),
  fund("Chico", "2026-12-11", 1010, 1e9),
];
const pf = [{ entidad: "B1", tnaClientes: 0.2 }, { entidad: "B2", tnaClientes: 0.22 }, { entidad: "B3", tnaClientes: 0.21 }, { entidad: "B4", tnaClientes: 0 }];

describe("tasas de referencia", () => {
  it("medianas de money market (solo fondos grandes en pesos) y de plazo fijo", () => {
    const r = referenceFromData(ultimo, penultimo, pf)!;
    expect(r.funds).toBe(5);
    expect(r.fciMmTna).toBeCloseTo(0.2, 3);
    expect(r.plazoFijoTna).toBe(0.21);
    expect(r.asOf).toBe("2026-12-11");
  });

  it("anualiza por los días entre cuotapartes (fin de semana)", () => {
    const lunes = names.map((n) => fund(n, "2026-12-14", 1000 * (1 + (0.2 * 3) / 365)));
    const viernes = names.map((n) => fund(n, "2026-12-11", 1000));
    expect(referenceFromData(lunes, viernes, pf)!.fciMmTna).toBeCloseTo(0.2, 3);
  });

  it("sin datos suficientes devuelve null", () => {
    expect(referenceFromData(ultimo.slice(0, 3), penultimo, pf)).toBeNull();
    expect(referenceFromData(ultimo, penultimo, [])).toBeNull();
  });

  it("la curva de caución va de la tasa money market (1 día) a la de plazo fijo (30 días)", () => {
    const ref = { asOf: "2026-12-11", fciMmTna: 0.2, plazoFijoTna: 0.23, funds: 10, source: "test" };
    const c = [1, 7, 14, 30, 60].map((d) => caucionReferenceTna(d, ref));
    expect(c[0]).toBeCloseTo(0.201, 3);
    expect(c[3]).toBe(0.23);
    expect(c[4]).toBe(0.23);
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
  });
});

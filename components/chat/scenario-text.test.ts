import { describe, expect, it } from "vitest";
import { detectIntent } from "./intents";
import { readScenario } from "./scenario-text";

describe("leer un escenario", () => {
  it("entiende ventas, gastos y colchón", () => {
    expect(readScenario("¿Y si vendo 20 % menos?")).toEqual({ sales: -20 });
    expect(readScenario("¿y si suben los gastos un 15%?")).toEqual({ spend: 15 });
    expect(readScenario("¿y si pongo 60 días de colchón?")).toEqual({ cushionDays: 60 });
    expect(readScenario("¿y si caen las ventas 30% y gasto 10% más?")).toEqual({ sales: -30, spend: 10 });
    expect(readScenario("what if sales drop 25%?")).toEqual({ sales: -25 });
  });
  it("respeta los límites y no inventa", () => {
    expect(readScenario("si vendo 95 % menos")).toEqual({ sales: -60 });
    expect(readScenario("comparar escenarios")).toEqual({});
    expect(readScenario("cambiar el colchón")).toBeNull();
    expect(readScenario("¿cuánto voy a ganar?")).toBeNull();
  });
  it("no pisa otras consultas", () => {
    const kind = (t: string) => detectIntent(t, "2026-12-15").kind;
    expect(kind("¿y si vendo 20 % menos?")).toBe("scenario");
    expect(kind("¿y si me pagan 15 días tarde?")).toBe("late");
    expect(kind("cambiar el colchón")).toBe("policy");
    expect(kind("¿y si el lunes tengo que pagar $5 M?")).toBe("guardian");
  });
});

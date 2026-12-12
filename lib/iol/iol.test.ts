import { describe, expect, it, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  normalizeAccessMode, normalizeBalance, normalizeCaucionQuote, normalizeCaucionQuotes,
  normalizeFciFunds, normalizeRate, normalizeValidation,
} from "./normalize";
import { extractPayload } from "./client";
import { mockAdapter } from "./mock";
import { withSafety } from "./safe";
import { IolError } from "./errors";

const fx = (n: string) => JSON.parse(fs.readFileSync(path.join("data", "fixtures", `${n}.json`), "utf8")) as unknown;

beforeAll(() => {
  process.env.AUDIT_FILE = "audit-log.test.jsonl";
});

describe("normalización de respuestas reales de IOL", () => {
  it("get_balance → saldo ARS por plazo", () => {
    const b = normalizeBalance(fx("get_balance"));
    expect(b.t0).toBe(3500);
    expect(b.availableForWithdrawal).toBe(3500);
  });
  it("get_caucion_rates y get_caucion_rate con rate null", () => {
    const qs = normalizeCaucionQuotes(fx("get_caucion_rates"));
    expect(qs).toHaveLength(3);
    expect(qs[0]).toEqual({ days: 1, dueDate: "2026-12-15", tna: null, minAmount: 100000 });
    expect(normalizeCaucionQuote(fx("get_caucion_rate_7")).dueDate).toBe("2026-12-21");
  });
  it("tasa en % o decimal → decimal", () => {
    expect(normalizeRate(32.5)).toBeCloseTo(0.325);
    expect(normalizeRate(0.325)).toBeCloseTo(0.325);
    expect(normalizeRate(null)).toBeNull();
  });
  it("get_fci_funds money market", () => {
    expect(normalizeFciFunds(fx("get_fci_funds_plazo_fijo_pesos")).map((f) => f.asset)).toEqual(["PRCPPEB", "ADRDOLA", "BAVPESA"]);
  });
  it("modo de acceso", () => {
    expect(normalizeAccessMode(fx("get_access_mode"))).toBe("automatic");
    expect(normalizeAccessMode({ mode: "confirm_operations" })).toBe("confirm");
    expect(normalizeAccessMode({ mode: "read_only" })).toBe("read_only");
  });
  it("validate_*: flujo de confirmación, estándar y DDJJ", () => {
    const c = normalizeValidation({ confirmation_url: "https://x/c", expires_at: "2026-12-14T15:00:00", expires_in: 600 }, "validate_caucion");
    expect(c.flow).toBe("confirmation");
    expect(c.confirmationUrl).toBe("https://x/c");
    expect(normalizeValidation({ validation_id: 123 }, "validate_caucion")).toMatchObject({ flow: "standard", validationId: "123" });
    expect(() => normalizeValidation({ requires_ddjj: true }, "validate_fci_subscription")).toThrow(IolError);
    expect(() => normalizeValidation({}, "validate_caucion")).toThrow(/ni confirmation_url/);
  });
  it("extractPayload prefiere structuredContent y si no parsea el texto", () => {
    expect(extractPayload({ structuredContent: { a: 1 }, content: [] })).toEqual({ a: 1 });
    expect(extractPayload({ content: [{ type: "text", text: '{"b":2}' }] })).toEqual({ b: 2 });
  });
});

describe("withSafety: topes no negociables", () => {
  const iol = withSafety(mockAdapter, { maxOperationArs: 150_000 });

  it("rechaza montos por encima de MAX_OPERATION_ARS sin llamar a IOL", async () => {
    await expect(iol.validateCaucion({ amount: 150_001, days: 7 })).rejects.toMatchObject({ code: "OVER_LIMIT" });
    await expect(iol.validateFciSubscription({ asset: "PRCPPEB", amount: 1e9 })).rejects.toMatchObject({ code: "OVER_LIMIT" });
    await expect(iol.placeCaucion({ amount: 200_000, days: 7, validationId: "x" })).rejects.toMatchObject({ code: "OVER_LIMIT" });
    await expect(iol.redeemFci({ asset: "PRCPPEB", isTotal: true, estimatedArs: 999_999, validationId: "x" })).rejects.toMatchObject({ code: "OVER_LIMIT" });
  });
  it("rechaza caución por debajo del mínimo de IOL", async () => {
    await expect(iol.validateCaucion({ amount: 50_000, days: 7 })).rejects.toMatchObject({ code: "BELOW_MINIMUM" });
  });
  it("una caución válida en el mock devuelve link de confirmación", async () => {
    const v = await iol.validateCaucion({ amount: 100_000, days: 7 });
    expect(v.flow).toBe("confirmation");
    expect(v.confirmationUrl).toMatch(/^\/api\/mock\/confirmar\//);
  });
  it("rechaza montos inválidos", async () => {
    await expect(iol.validateFciSubscription({ asset: "PRCPPEB", amount: -5 })).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

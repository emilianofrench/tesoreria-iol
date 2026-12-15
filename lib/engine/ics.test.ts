import { describe, expect, it } from "vitest";
import type { CashEvent, Suggestion } from "@/lib/contracts";
import { buildIcs, planEntries } from "./ics";

const pay = (concept: string, date: string, businessDate = date): CashEvent => ({ id: `1-${date}`, sourceRow: 1, date, businessDate, concept, amount: 9_500_000, type: "egreso" });
const caucion: Suggestion = {
  id: "s1", layer: "reserva", instrument: "caucion", amount: 4_000_000, startDate: "2026-12-15", endDate: "2026-12-17", days: 2, tna: 0.21, tnaSource: "iol",
  estimatedInterest: 4600, covers: [], reason: "COVERS_PAYMENT", reasonText: "Cubre Aguinaldo, Impuestos; y Proveedores (18/12).",
};
const plan = { createdAt: "2026-12-15T13:45:10.123Z", payments: [pay("Aguinaldo", "2026-12-18"), pay("Alquiler", "2027-01-02", "2026-12-31")], ladder: [caucion] };

describe("vencimientos en formato iCalendar", () => {
  it("incluye cada pago y cada caución, en orden de fecha", () => {
    expect(planEntries(plan).map((e) => [e.date, e.uid])).toEqual([
      ["2026-12-17", "caucion-20261215-20261217"],
      ["2026-12-18", "pago-aguinaldo-20261218"],
      ["2026-12-31", "pago-alquiler-20270102"],
    ]);
  });

  it("cumple el formato: CRLF, líneas de hasta 75 bytes, comas escapadas y fin exclusivo", () => {
    const ics = buildIcs(plan);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replaceAll("\r\n", "")).not.toContain("\n");
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    const unfolded = ics.replaceAll("\r\n ", "");
    expect(unfolded).toContain("Cubre Aguinaldo\\, Impuestos\; y Proveedores");
    expect(unfolded).toContain("DTSTAMP:20261215T134510Z");
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101");
  });

  it("avisa que la caución es una propuesta y numera los UID repetidos", () => {
    expect(planEntries(plan)[0].detail).toContain("solo vence si la colocaste");
    const uids = planEntries({ ladder: [], payments: [pay("Flete", "2026-12-18"), pay("Flete", "2026-12-18")] }).map((e) => e.uid);
    expect(new Set(uids).size).toBe(2);
  });
});

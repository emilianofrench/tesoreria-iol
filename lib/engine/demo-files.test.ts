import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as XLSX from "xlsx";
import { parseCalendar } from "./calendar";
import { parseFlow } from "./flow";

const sheet = (file: string): unknown[][] => {
  const wb = XLSX.read(fs.readFileSync(file));
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
};

describe("Excel de demo (docs/demo)", () => {
  it("el calendario se lee sin errores", () => {
    const { rows, errors } = parseCalendar(sheet("docs/demo/calendario-demo.xlsx"));
    expect(errors).toEqual([]);
    expect(rows.length).toBeGreaterThan(60);
  });
  it("el flujo de caja se lee sin errores y con 12 meses", () => {
    const res = parseFlow(sheet("docs/demo/flujo-demo.xlsx"));
    expect(res.errors ?? []).toEqual([]);
    expect(res.rows.length).toBe(12);
  });
});

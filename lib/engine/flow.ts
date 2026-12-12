import type { Ars, CanonicalColumn, CashEvent, CategorySummary, MonthlyFlowRow, RowError } from "@/lib/contracts";
import { normHeader, parseAmount, parseDate } from "./calendar";

export const CANONICAL: readonly CanonicalColumn[] = ["mes", "ingresos", "sueldos", "proveedores", "impuestos", "alquiler", "otros", "ignorar"];
const EXPENSE_COLS = ["sueldos", "proveedores", "impuestos", "alquiler", "otros"] as const;

/** "2026-07", "07/2026", "jul-26", fecha o serial de Excel → "YYYY-MM". */
export function parseMonth(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  const mmYYYY = /^(\d{1,2})[/-](\d{4})$/.exec(s);
  if (mmYYYY) return `${mmYYYY[2]}-${mmYYYY[1].padStart(2, "0")}`;
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const named = /^([a-z]{3})[a-z]*[\s/-]*(\d{2}|\d{4})$/.exec(normHeader(s));
  if (named && MES.includes(named[1])) {
    const y = named[2].length === 2 ? `20${named[2]}` : named[2];
    return `${y}-${String(MES.indexOf(named[1]) + 1).padStart(2, "0")}`;
  }
  const d = parseDate(v);
  return d ? d.slice(0, 7) : null;
}

/**
 * rows[0] = encabezados. Sin `mapping`, reconoce las columnas canónicas por nombre y
 * devuelve en `unknownColumns` las que no reconoce (→ Claude propone mapeo).
 * Con `mapping` (columna del archivo → canónica) usa ese mapeo.
 */
export function parseFlow(rows: unknown[][], mapping?: Record<string, CanonicalColumn>) {
  const errors: RowError[] = [];
  const headers = (rows[0] ?? []).map((h) => String(h ?? "").trim());
  const colFor = headers.map((h): CanonicalColumn | null => {
    if (mapping) return mapping[h] ?? null;
    const n = normHeader(h);
    return (CANONICAL as readonly string[]).includes(n) && n !== "ignorar" ? (n as CanonicalColumn) : null;
  });
  const unknownColumns = mapping ? [] : headers.filter((h, i) => h && colFor[i] === null);
  if (!colFor.includes("mes")) {
    return { rows: [] as MonthlyFlowRow[], errors: [{ rowNumber: 0, message: "No se encontró la columna del mes." }], unknownColumns, headers };
  }
  if (!mapping && unknownColumns.length) return { rows: [] as MonthlyFlowRow[], errors, unknownColumns, headers };

  const out: MonthlyFlowRow[] = [];
  rows.slice(1).forEach((r, i) => {
    const rowNumber = i + 1;
    if (!r || r.every((c) => c === null || c === undefined || String(c).trim() === "")) return;
    let mes: string | null = null;
    let ingresos = 0;
    const gastos: Record<string, Ars> = {};
    let bad = false;
    colFor.forEach((col, j) => {
      if (!col || col === "ignorar") return;
      if (col === "mes") {
        mes = parseMonth(r[j]);
        if (!mes) { errors.push({ rowNumber, column: headers[j], message: `Mes inválido: "${String(r[j] ?? "")}".` }); bad = true; }
        return;
      }
      const raw = r[j];
      const n = raw === null || raw === undefined || String(raw).trim() === "" ? 0 : parseAmount(raw);
      if (n === null) { errors.push({ rowNumber, column: headers[j], message: `Monto inválido: "${String(raw)}".` }); bad = true; return; }
      if (col === "ingresos") ingresos += Math.abs(n);
      else gastos[col] = (gastos[col] ?? 0) + Math.abs(n);
    });
    if (!bad && mes) out.push({ mes, ingresos, gastos });
  });
  return { rows: out, errors, unknownColumns, headers };
}

const monthlyTotal = (r: MonthlyFlowRow) => Object.values(r.gastos).reduce((a, b) => a + b, 0);

/** Gasto diario promedio (días corridos). Prioriza el flujo histórico; si no hay, el calendario. */
export function dailyAverageSpend(flow: MonthlyFlowRow[] | null, events: CashEvent[], horizonDays: number): Ars {
  if (flow && flow.length) {
    const avgMonth = flow.reduce((a, r) => a + monthlyTotal(r), 0) / flow.length;
    return Math.round(avgMonth / 30);
  }
  const out = events.filter((e) => e.type === "egreso").reduce((a, e) => a + e.amount, 0);
  return Math.round(out / horizonDays);
}

export function categorySummary(flow: MonthlyFlowRow[] | null, events: CashEvent[], horizonDays: number): CategorySummary[] {
  const acc = new Map<string, { type: "ingreso" | "egreso"; monthly: number }>();
  if (flow && flow.length) {
    const n = flow.length;
    for (const r of flow) {
      const add = (k: string, type: "ingreso" | "egreso", v: number) => {
        const cur = acc.get(k) ?? { type, monthly: 0 };
        cur.monthly += v / n;
        acc.set(k, cur);
      };
      add("ingresos", "ingreso", r.ingresos);
      for (const c of EXPENSE_COLS) if (r.gastos[c]) add(c, "egreso", r.gastos[c]);
      for (const [k, v] of Object.entries(r.gastos)) if (!(EXPENSE_COLS as readonly string[]).includes(k)) add(k, "egreso", v);
    }
  } else {
    const factor = 30 / horizonDays;
    for (const e of events) {
      const cur = acc.get(e.concept) ?? { type: e.type, monthly: 0 };
      cur.monthly += e.amount * factor;
      acc.set(e.concept, cur);
    }
  }
  const totals = { ingreso: 0, egreso: 0 };
  for (const v of acc.values()) totals[v.type] += v.monthly;
  return [...acc.entries()]
    .map(([category, v]) => ({
      category,
      type: v.type,
      monthlyAverage: Math.round(v.monthly),
      share: totals[v.type] ? Math.round((v.monthly / totals[v.type]) * 1000) / 1000 : 0,
    }))
    .sort((a, b) => (a.type === b.type ? b.monthlyAverage - a.monthlyAverage : a.type === "egreso" ? -1 : 1));
}

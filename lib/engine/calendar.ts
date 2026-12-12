import type { CalendarRow, CashEvent, FlowType, IsoDate, Recurrence, RowError } from "@/lib/contracts";
import { addDays, isValidIsoDate, lastDayOfMonth, onOrNextBusinessDay, onOrPrevBusinessDay, type Holidays } from "./businessDays";

/** Normaliza encabezados: minúsculas, sin acentos ni espacios extra. */
export const normHeader = (s: unknown): string =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

const REQUIRED = ["fecha", "concepto", "monto", "tipo"] as const;

/** Excel guarda fechas como número de serie (días desde 1899-12-30). */
export function parseDate(v: unknown): IsoDate | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === "number" && Number.isFinite(v) && v > 20000 && v < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000).toISOString().slice(0, 10);
  }
  const s = String(v ?? "").trim();
  if (isValidIsoDate(s.slice(0, 10)) && /^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(s); // DD/MM/YYYY (formato argentino)
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    const iso = `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return isValidIsoDate(iso) ? iso : null;
  }
  return null;
}

/** Montos: número, "9500000", "9.500.000", "$ 9.500.000,50", "9,500,000". Devuelve pesos enteros. */
export function parseAmount(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : null;
  let s = String(v ?? "").replace(/[$\s]/g, "").trim();
  if (!s) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : null;
}

const TIPOS: Record<string, FlowType> = { ingreso: "ingreso", ingresos: "ingreso", egreso: "egreso", egresos: "egreso", gasto: "egreso", pago: "egreso", cobro: "ingreso" };
const RECS: Record<string, Recurrence> = { unica: "unica", "": "unica", "una vez": "unica", mensual: "mensual", quincenal: "quincenal" };

/** rows[0] = encabezados. Devuelve filas válidas y errores por fila (fila 1 = primera de datos). */
export function parseCalendar(rows: unknown[][]): { rows: CalendarRow[]; errors: RowError[] } {
  const errors: RowError[] = [];
  if (rows.length === 0) return { rows: [], errors: [{ rowNumber: 0, message: "El archivo está vacío." }] };
  const headers = rows[0].map(normHeader);
  const idx = (name: string) => headers.indexOf(name);
  const missing = REQUIRED.filter((h) => idx(h) < 0);
  if (missing.length) {
    return {
      rows: [],
      errors: [{ rowNumber: 0, message: `Faltan columnas: ${missing.join(", ")}. Se esperan: fecha, concepto, monto, tipo, recurrencia.` }],
    };
  }
  const out: CalendarRow[] = [];
  rows.slice(1).forEach((r, i) => {
    const rowNumber = i + 1;
    if (!r || r.every((c) => c === null || c === undefined || String(c).trim() === "")) return;
    const get = (h: string) => (idx(h) >= 0 ? r[idx(h)] : undefined);
    const rowErrors: RowError[] = [];
    const fecha = parseDate(get("fecha"));
    if (!fecha) rowErrors.push({ rowNumber, column: "fecha", message: `Fecha inválida: "${String(get("fecha") ?? "")}". Usá AAAA-MM-DD o DD/MM/AAAA.` });
    const concepto = String(get("concepto") ?? "").trim();
    if (!concepto) rowErrors.push({ rowNumber, column: "concepto", message: "Falta el concepto." });
    const rawMonto = parseAmount(get("monto"));
    if (rawMonto === null || rawMonto === 0) rowErrors.push({ rowNumber, column: "monto", message: `Monto inválido: "${String(get("monto") ?? "")}".` });
    const tipo = TIPOS[normHeader(get("tipo"))];
    if (!tipo) rowErrors.push({ rowNumber, column: "tipo", message: `Tipo inválido: "${String(get("tipo") ?? "")}". Debe ser ingreso o egreso.` });
    const recurrencia = RECS[normHeader(get("recurrencia"))];
    if (!recurrencia) rowErrors.push({ rowNumber, column: "recurrencia", message: `Recurrencia inválida: "${String(get("recurrencia") ?? "")}". Debe ser unica, mensual o quincenal.` });
    if (rowErrors.length) return void errors.push(...rowErrors);
    out.push({ rowNumber, fecha: fecha!, concepto, monto: Math.abs(rawMonto!), tipo: tipo!, recurrencia: recurrencia! });
  });
  if (out.length === 0 && errors.length === 0) errors.push({ rowNumber: 0, message: "No hay filas con datos." });
  return { rows: out, errors };
}

function monthDate(year: number, month1: number, day: number): IsoDate {
  const y = year + Math.floor((month1 - 1) / 12);
  const m = ((month1 - 1) % 12 + 12) % 12 + 1;
  const d = Math.min(day, lastDayOfMonth(y, m));
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Fechas nominales de una fila dentro de [from, to]. */
function occurrences(row: CalendarRow, from: IsoDate, to: IsoDate): IsoDate[] {
  if (row.recurrencia === "unica") return row.fecha >= from && row.fecha <= to ? [row.fecha] : [];
  const y = +row.fecha.slice(0, 4);
  const m = +row.fecha.slice(5, 7);
  const day = +row.fecha.slice(8, 10);
  const days = row.recurrencia === "mensual" ? [day] : [day, day <= 15 ? day + 15 : day - 15].sort((a, b) => a - b);
  const out: IsoDate[] = [];
  for (let k = 0; ; k++) {
    const first = monthDate(y, m + k, 1);
    if (first > to) break;
    for (const d of days) {
      const date = monthDate(y, m + k, d);
      if (date >= row.fecha && date >= from && date <= to) out.push(date);
    }
  }
  return out;
}

/**
 * Expande recurrencias en [from, from + horizonDays - 1]. Egresos en día no hábil se
 * corren al hábil anterior (nunca antes de `from`); ingresos al hábil siguiente.
 */
export function expandRecurrences(rows: CalendarRow[], from: IsoDate, horizonDays: number, holidays: Holidays): CashEvent[] {
  const to = addDays(from, horizonDays - 1);
  const events: CashEvent[] = [];
  for (const row of rows) {
    for (const date of occurrences(row, from, to)) {
      let businessDate = row.tipo === "egreso" ? onOrPrevBusinessDay(date, holidays) : onOrNextBusinessDay(date, holidays);
      if (businessDate < from) businessDate = from;
      events.push({ id: `${row.rowNumber}-${date}`, sourceRow: row.rowNumber, date, businessDate, concept: row.concepto, amount: row.monto, type: row.tipo });
    }
  }
  return events.sort((a, b) => a.businessDate.localeCompare(b.businessDate) || (a.type === "ingreso" ? -1 : 1) || a.id.localeCompare(b.id));
}

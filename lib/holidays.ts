import fs from "node:fs/promises";
import path from "node:path";
import type { IsoDate } from "@/lib/contracts";

/**
 * Feriados nacionales: argentinadatos.com con fallback a data/feriados.json.
 * Cache en memoria por proceso.
 */
const cache = new Map<number, IsoDate[]>();

async function fromApi(year: number): Promise<IsoDate[]> {
  const res = await fetch(`https://api.argentinadatos.com/v1/feriados/${year}`, {
    headers: { "User-Agent": "tesorero-iol/0.1", Accept: "application/json" },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`feriados ${year}: HTTP ${res.status}`);
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) throw new Error("feriados: formato inesperado");
  return data.flatMap((x: unknown) =>
    x && typeof x === "object" && typeof (x as { fecha?: unknown }).fecha === "string" ? [(x as { fecha: string }).fecha] : [],
  );
}

async function fromFile(year: number): Promise<IsoDate[]> {
  const text = await fs.readFile(path.join(process.cwd(), "data", "feriados.json"), "utf8");
  const json = JSON.parse(text) as Record<string, { fecha: string }[]>;
  return (json[String(year)] ?? []).map((f) => f.fecha);
}

export async function getHolidays(years: number[]): Promise<Set<IsoDate>> {
  const out = new Set<IsoDate>();
  for (const y of new Set(years)) {
    if (!cache.has(y)) {
      let list: IsoDate[];
      try {
        list = await fromApi(y);
      } catch {
        list = await fromFile(y).catch(() => []);
      }
      cache.set(y, list);
    }
    for (const d of cache.get(y) ?? []) out.add(d);
  }
  return out;
}

/** Años que cubre un horizonte (para pedir feriados). */
export function yearsFor(from: IsoDate, horizonDays: number): number[] {
  const y0 = +from.slice(0, 4);
  const end = new Date(Date.UTC(y0, +from.slice(5, 7) - 1, +from.slice(8, 10) + horizonDays + 10)).getUTCFullYear();
  return Array.from({ length: end - y0 + 1 }, (_, i) => y0 + i);
}

/** Hoy en Buenos Aires como YYYY-MM-DD. */
export function todayBA(): IsoDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

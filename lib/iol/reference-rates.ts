/**
 * Tasas de referencia reales para el modo simulado (IOL_MOCK=true), de ArgentinaDatos (datos públicos de CNV y BCRA):
 * - FCI money market: mediana de la TNA implícita entre los dos últimos valores de cuotaparte de los fondos grandes en pesos.
 * - Plazo fijo: mediana de la TNA para clientes que publican los bancos.
 * No hay una fuente pública de caución: el mock arma su curva entre esas dos tasas (ver caucionReferenceTna).
 * Si la fuente no responde, devuelve null y el mock usa su curva fija.
 */
import type { IsoDate, ReferenceRates } from "@/lib/contracts";

const BASE = "https://api.argentinadatos.com/v1/finanzas";
const TTL_MS = 6 * 3_600_000;
const TIMEOUT_MS = 8000; // la fuente a veces tarda más de 4 s
const MIN_PATRIMONIO = 1e11; // fondos grandes: menos ruido día a día

interface FciRow {
  fondo: string;
  fecha: IsoDate;
  vcp: number;
  patrimonio: number;
}
interface PlazoFijoRow {
  entidad: string;
  tnaClientes: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Cálculo puro (con tests): null si los datos no alcanzan o dan algo fuera de rango. */
export function referenceFromData(ultimo: FciRow[], penultimo: FciRow[], plazoFijo: PlazoFijoRow[]): ReferenceRates | null {
  const prev = new Map(penultimo.map((r) => [r.fondo, r]));
  const tnas: number[] = [];
  let asOf = "";
  for (const r of ultimo) {
    const p = prev.get(r.fondo);
    if (!p || /d[oó]lar|usd/i.test(r.fondo) || !(r.patrimonio >= MIN_PATRIMONIO) || !(r.vcp > 0) || !(p.vcp > 0)) continue;
    const days = (Date.parse(r.fecha) - Date.parse(p.fecha)) / 86_400_000;
    if (!(days > 0 && days <= 7)) continue;
    tnas.push(((r.vcp / p.vcp - 1) * 365) / days);
    if (r.fecha > asOf) asOf = r.fecha;
  }
  const fciMmTna = median(tnas);
  const plazoFijoTna = median(plazoFijo.map((b) => b.tnaClientes).filter((t) => t > 0 && t < 2));
  const sane = (t: number) => Number.isFinite(t) && t > 0.01 && t < 2;
  if (tnas.length < 5 || !sane(fciMmTna) || !sane(plazoFijoTna)) return null;
  return {
    asOf,
    fciMmTna: Math.round(fciMmTna * 10_000) / 10_000,
    plazoFijoTna: Math.round(plazoFijoTna * 10_000) / 10_000,
    funds: tnas.length,
    source: "ArgentinaDatos (CNV y BCRA)",
  };
}

/** Curva de caución de referencia: de la tasa de los money market (1 día) a la del plazo fijo (30 días o más). */
export function caucionReferenceTna(days: number, ref: ReferenceRates): number {
  const w = Math.min(Math.max(days, 1), 30) / 30;
  return Math.round((ref.fciMmTna + (ref.plazoFijoTna - ref.fciMmTna) * w) * 10_000) / 10_000;
}

type G = typeof globalThis & { __refRates?: { at: number; value: ReferenceRates | null } };
const g = globalThis as G;

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`ArgentinaDatos ${res.status}`);
  return (await res.json()) as T;
}

/** Tasas de referencia del día (cache de 6 h; si falló, se reintenta a los 10 minutos). */
export async function referenceRates(): Promise<ReferenceRates | null> {
  const cached = g.__refRates;
  if (cached && Date.now() - cached.at < (cached.value ? TTL_MS : 10 * 60_000)) return cached.value;
  let value: ReferenceRates | null = null;
  try {
    const [u, p, pf] = await Promise.all([
      getJson<FciRow[]>("fci/mercadoDinero/ultimo"),
      getJson<FciRow[]>("fci/mercadoDinero/penultimo"),
      getJson<PlazoFijoRow[]>("tasas/plazoFijo"),
    ]);
    value = referenceFromData(u, p, pf);
  } catch (err) {
    console.error("[tasas de referencia]", err instanceof Error ? err.message : err);
  }
  g.__refRates = { at: Date.now(), value };
  return value;
}

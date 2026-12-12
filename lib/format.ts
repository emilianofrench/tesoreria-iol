import type { Ars, IsoDate } from "@/lib/contracts";

const arsFormatter = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** `1234567` → `"$ 1.234.567"`; negativos: `"-$ 1.234.567"`. */
export function formatArs(amount: Ars): string {
  const rounded = Math.round(amount);
  const abs = arsFormatter.format(Math.abs(rounded));
  return rounded < 0 ? `-$ ${abs}` : `$ ${abs}`;
}

/** Versión compacta para ejes de gráficos: `$ 23,5 M`, `$ 850 K`. */
export function formatArsCompact(amount: Ars): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    return `${sign}$ ${(abs / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  }
  if (abs >= 1_000) {
    return `${sign}$ ${(abs / 1_000).toLocaleString("es-AR", { maximumFractionDigits: 0 })} K`;
  }
  return `${sign}$ ${abs.toLocaleString("es-AR")}`;
}

/** TNA decimal → `"32,5 %"`. */
export function formatTna(tna: number): string {
  return `${(tna * 100).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

/** `"2026-12-18"` → `"18/12/2026"` (sin pasar por Date, para no correr la zona horaria). */
export function formatDate(date: IsoDate): string {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

/** `"2026-12-18"` → `"vie 18 dic"`. */
export function formatDateShort(date: IsoDate): string {
  const [y, m, d] = date.split("-").map(Number);
  // Mediodía UTC: cae en el mismo día calendario en Buenos Aires.
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt
    .toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .replace(/\./g, "")
    .replace(",", "");
}

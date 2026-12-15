import type { Ars, IsoDate } from "@/lib/contracts";
import { isEnglish } from "@/lib/i18n";

const locale = () => (isEnglish() ? "en-US" : "es-AR");
/** En inglés se escribe "AR$" para que no se lea como dólares. */
const sign = () => (isEnglish() ? "AR$" : "$");

/** `1234567` → `"$ 1.234.567"`; negativos: `"-$ 1.234.567"`. En inglés: `"AR$ 1,234,567"`. */
export function formatArs(amount: Ars): string {
  const rounded = Math.round(amount);
  return `${rounded < 0 ? "-" : ""}${sign()} ${formatNumber(Math.abs(rounded))}`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString(locale(), { maximumFractionDigits: 0 });
}

/** Versión compacta para ejes de gráficos: `$ 23,5 M`, `$ 850 K`. En inglés: `AR$ 23.5M`. */
export function formatArsCompact(amount: Ars): string {
  const abs = Math.abs(amount);
  const gap = isEnglish() ? "" : " ";
  const [value, digits, unit] = abs >= 1_000_000 ? [abs / 1_000_000, 1, `${gap}M`] : abs >= 1_000 ? [abs / 1_000, 0, `${gap}K`] : [abs, 3, ""];
  return `${amount < 0 ? "-" : ""}${sign()} ${value.toLocaleString(locale(), { maximumFractionDigits: digits })}${unit}`;
}

/** Ancho del eje de montos: "AR$ 120M" es más largo que "$ 120 M" y si no entra se parte en dos renglones. */
export const moneyAxisWidth = () => (isEnglish() ? 86 : 72);

/** TNA decimal → `"32,5 %"`. En inglés: `"32.5%"`. */
export function formatTna(tna: number): string {
  return `${(tna * 100).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${isEnglish() ? "" : " "}%`;
}

/** Porcentaje entero: `28 %`. En inglés: `28%`. */
export function formatPct(n: number): string {
  return `${n}${isEnglish() ? "" : " "}%`;
}

/** Mediodía UTC: cae en el mismo día calendario en Buenos Aires. */
const noon = (date: IsoDate) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
};

/** `"2026-12-18"` → `"18/12/2026"`. En inglés: `"Dec 18, 2026"`, para no confundir día y mes. */
export function formatDate(date: IsoDate): string {
  if (isEnglish()) return noon(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

/** `"2026-12-18"` → `"vie 18 dic"`. En inglés: `"Fri, Dec 18"`. */
export function formatDateShort(date: IsoDate): string {
  const text = noon(date).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return isEnglish() ? text : text.replace(/\./g, "").replace(",", "");
}

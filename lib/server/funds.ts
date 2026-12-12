import "server-only";
import type { FundStats, MarketSnapshot, OnIdea, Sector, StockIdea } from "@/lib/contracts";
import { getIol } from "@/lib/iol";
import { addDays } from "@/lib/engine/businessDays";
import { fundStatsFromBars, median } from "@/lib/engine/funds";
import { todayBA } from "@/lib/holidays";
import { config } from "@/lib/config";

const WINDOW_DAYS = 91;
type G = typeof globalThis & { __funds?: { at: number; key: string; value: FundStats[] }; __pf?: { at: number; value: PlazoFijo } };
const g = globalThis as G;
const HOUR = 3_600_000;

/** TNA real (90 días) de los FCI money market y de renta fija en pesos, con la cuotaparte de IOL. Cache 1 h. */
export async function getFundStats(market: MarketSnapshot): Promise<FundStats[]> {
  const key = `${config.iolMock}-${market.fci.map((f) => f.asset).join(",")}`;
  if (g.__funds && g.__funds.key === key && Date.now() - g.__funds.at < HOUR) return g.__funds.value;
  const to = todayBA();
  const from = addDays(to, -WINDOW_DAYS);
  const iol = getIol();
  const funds = market.fci.filter((f) => f.operable && f.currency === "ARS" && (f.fciType === "plazo_fijo_pesos" || f.fciType === "renta_fija_pesos")).slice(0, 12);
  const stats = await Promise.all(
    funds.map(async (f): Promise<FundStats | null> => {
      const bars = await iol.getPriceHistory(f.asset, from, to).catch(() => []);
      const s = fundStatsFromBars(bars);
      return s ? { asset: f.asset, description: f.description, fciType: f.fciType, ...s, source: "iol" } : null;
    }),
  );
  const value = stats.filter((s): s is FundStats => s !== null);
  if (value.length) g.__funds = { at: Date.now(), key, value };
  return value;
}

export interface PlazoFijo {
  tna: number;
  banks: number;
  bna: number | null;
  source: string;
}

/** Plazo fijo a 30 días: mediana de la TNA de los bancos (datos del BCRA vía argentinadatos.com). Cache 1 h; fallback a la foto del 12/12. */
export async function getPlazoFijo(): Promise<PlazoFijo> {
  if (g.__pf && Date.now() - g.__pf.at < HOUR) return g.__pf.value;
  let list: unknown;
  let source = "BCRA vía argentinadatos.com";
  try {
    const res = await fetch("https://api.argentinadatos.com/v1/finanzas/tasas/plazoFijo", {
      headers: { "User-Agent": "tesorero-iol/0.1", Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    list = await res.json();
  } catch {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    list = JSON.parse(await fs.readFile(path.join(process.cwd(), "data/fixtures/plazo_fijo_bancos.json"), "utf8"));
    source = "BCRA vía argentinadatos.com (foto del 12/12)";
  }
  const rows = (Array.isArray(list) ? list : []).flatMap((x: unknown) => {
    const r = x as { entidad?: unknown; tnaClientes?: unknown };
    return typeof r?.tnaClientes === "number" && r.tnaClientes > 0 ? [{ entidad: String(r.entidad ?? ""), tna: r.tnaClientes }] : [];
  });
  const value: PlazoFijo = {
    tna: median(rows.map((r) => r.tna)),
    banks: rows.length,
    bna: rows.find((r) => /NACION ARGENTINA/i.test(r.entidad))?.tna ?? null,
    source,
  };
  if (rows.length) g.__pf = { at: Date.now(), value };
  return value;
}

/** Acciones y CEDEARs por sector: solo ideas para mirar (la app no las opera). */
export const SECTOR_TICKERS: Record<Sector, { symbol: string; name: string }[]> = {
  energia: [{ symbol: "YPFD", name: "YPF" }, { symbol: "PAMP", name: "Pampa Energía" }, { symbol: "VIST", name: "Vista Energy" }],
  bancos: [{ symbol: "GGAL", name: "Grupo Financiero Galicia" }, { symbol: "BMA", name: "Banco Macro" }, { symbol: "BBAR", name: "BBVA Argentina" }],
  utilities: [{ symbol: "TGSU2", name: "Transportadora Gas del Sur" }, { symbol: "CEPU", name: "Central Puerto" }, { symbol: "EDN", name: "Edenor" }],
  materiales: [{ symbol: "ALUA", name: "Aluar" }, { symbol: "TXAR", name: "Ternium Argentina" }, { symbol: "CRES", name: "Cresud" }],
  tecnologia: [{ symbol: "MELI", name: "MercadoLibre (CEDEAR)" }, { symbol: "AAPL", name: "Apple (CEDEAR)" }, { symbol: "MSFT", name: "Microsoft (CEDEAR)" }],
  consumo: [{ symbol: "KO", name: "Coca-Cola (CEDEAR)" }, { symbol: "WMT", name: "Walmart (CEDEAR)" }, { symbol: "MOLI", name: "Molinos Río de la Plata" }],
};

export async function getStockIdeas(sectors: Sector[]): Promise<StockIdea[]> {
  const chosen = sectors.length ? sectors : (Object.keys(SECTOR_TICKERS) as Sector[]);
  const to = todayBA();
  const from = addDays(to, -WINDOW_DAYS);
  const iol = getIol();
  const items = chosen.flatMap((sector) => SECTOR_TICKERS[sector].slice(0, sectors.length ? 3 : 1).map((t) => ({ ...t, sector })));
  return Promise.all(
    items.map(async (t): Promise<StockIdea> => {
      const bars = await iol.getPriceHistory(t.symbol, from, to).catch(() => []);
      const s = bars.length >= 10 ? fundStatsFromBars(bars) : null;
      const first = bars[0]?.close;
      const last = bars[bars.length - 1]?.close;
      return { ...t, return90d: first && last ? Math.round((last / first - 1) * 10_000) / 10_000 : null, maxDrawdown: s?.maxDrawdown ?? null };
    }),
  );
}

/**
 * Obligaciones negociables: busca en get_yield_curves la curva de deuda corporativa y devuelve las de mayor TIR
 * (puntos "fitted", con al menos `minDays` al vencimiento). Sin curva → [] y la UI lo avisa.
 */
export async function getOnIdeas(minDays = 90, n = 3): Promise<OnIdea[]> {
  const iol = getIol();
  const curves = await iol.getYieldCurves().catch(() => []);
  const on = curves.find((c) => /obligaci|corporat|\bON\b|empresa/i.test(`${c.label} ${c.id}`));
  if (!on) return [];
  const curve = await iol.getYieldCurve(on.id).catch(() => null);
  if (!curve) return [];
  return curve.points
    .filter((p) => p.state === "fitted" && p.days >= minDays && p.tir > 0 && p.tir < 0.5)
    .sort((a, b) => b.tir - a.tir)
    .slice(0, n)
    .map((p) => ({ symbol: p.ticker, maturityDate: p.maturityDate, tir: p.tir, curveLabel: curve.label }));
}

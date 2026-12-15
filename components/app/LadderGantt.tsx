"use client";

import { useState } from "react";
import type { CashEvent, IsoDate, Suggestion } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { formatArs, formatArsCompact, formatDate, formatDateShort, formatTna } from "@/lib/format";
import { tr } from "@/lib/i18n";

const DAY = 86_400_000;
const toMs = (d: IsoDate) => {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
};

const LAYER_COLOR: Record<Suggestion["layer"], string> = {
  liquidez: "bg-sky-500 text-white",
  reserva: "bg-brand text-on-brand",
  excedente: "bg-emerald-500 text-white",
};

/**
 * Escalera de cauciones (Gantt): una barra por caución de startDate a endDate y los pagos como
 * líneas verticales. Cada caución vence antes de los pagos que cubre.
 */
export function LadderGantt({ ladder, payments }: { ladder: Suggestion[]; payments: CashEvent[] }) {
  const [hover, setHover] = useState<string | null>(null);
  if (!ladder.length) return <p className="text-sm text-ink-muted">{tr("No hay cauciones en el plan.")}</p>;

  const starts = ladder.map((s) => toMs(s.startDate));
  const ends = ladder.map((s) => toMs(s.endDate ?? s.startDate));
  const pays = payments.map((p) => toMs(p.businessDate));
  const min = Math.min(...starts, ...pays) - DAY;
  const max = Math.max(...ends, ...pays) + 2 * DAY;
  const span = max - min;
  const pct = (ms: number) => ((ms - min) / span) * 100;

  // Marcas de eje: el 1 y el 15 de cada mes.
  const ticks: number[] = [];
  const d0 = new Date(min);
  for (let t = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1); t <= max; ) {
    const d = new Date(t);
    for (const day of [1, 15]) {
      const tt = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), day);
      if (tt >= min && tt <= max) ticks.push(tt);
    }
    t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }

  const hovered = ladder.find((s) => s.id === hover);
  const coveredByHover = new Set(hovered?.covers ?? []);

  // Agrupar pagos del mismo día hábil para no superponer etiquetas.
  const byDay = new Map<string, CashEvent[]>();
  for (const p of payments) byDay.set(p.businessDate, [...(byDay.get(p.businessDate) ?? []), p]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-x-auto">
        <div className="relative min-w-[720px]">
          {/* Pagos: líneas verticales sobre todas las filas */}
          <div className="relative ml-40 h-16">
            {[...byDay.entries()].map(([day, evs], i) => {
              const total = evs.reduce((s, e) => s + e.amount, 0);
              const hl = evs.some((e) => coveredByHover.has(e.id));
              return (
                <div
                  key={day}
                  className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
                  style={{ left: `${pct(toMs(day))}%` }}
                  title={tr(`${formatDate(day)}\n${evs.map((e) => `${e.concept}: ${formatArs(e.amount)}`).join("\n")}`)}
                >
                  <span className={cn("whitespace-nowrap text-[10px] font-semibold", hl ? "text-red-700" : "text-red-600/80", i % 2 === 1 && "mb-3")}>
                    {formatArsCompact(total)}
                  </span>
                  <span className={cn("size-2 rounded-full", hl ? "bg-red-600 ring-4 ring-red-200" : "bg-red-500")} />
                </div>
              );
            })}
          </div>

          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 right-0 left-40">
              {[...byDay.keys()].map((day) => (
                <div
                  key={day}
                  className={cn(
                    "absolute inset-y-0 border-l border-dashed",
                    payments.some((p) => p.businessDate === day && coveredByHover.has(p.id)) ? "border-red-500" : "border-red-300",
                  )}
                  style={{ left: `${pct(toMs(day))}%` }}
                />
              ))}
            </div>

            {ladder.map((s) => {
              const left = pct(toMs(s.startDate));
              const width = Math.max(pct(toMs(s.endDate ?? s.startDate)) - left, 0.8);
              return (
                <div
                  key={s.id}
                  className="flex h-11 items-center"
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                >
                  <div className="w-40 shrink-0 pr-3 text-xs">
                    <p className="font-semibold text-ink">{formatArsCompact(s.amount)}</p>
                    <p className="text-ink-muted">
                      {s.days} d · {tr(s.tna === null ? "—" : formatTna(s.tna))}
                    </p>
                  </div>
                  <div className="relative h-full flex-1">
                    <div
                      className={cn(
                        "absolute top-1/2 flex h-7 -translate-y-1/2 items-center rounded-md px-2 text-[11px] font-medium shadow-sm transition-opacity",
                        LAYER_COLOR[s.layer],
                        hover && hover !== s.id && "opacity-40",
                      )}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={tr(s.reasonText)}
                    >
                      {width > 14 && <span className="truncate">{tr("vence")} {formatDateShort(s.endDate ?? s.startDate)}</span>}
                    </div>
                    {width <= 14 && (
                      <span
                        className="absolute top-1/2 -translate-y-1/2 pl-1.5 text-[11px] whitespace-nowrap text-ink-muted"
                        style={{ left: `${left + width}%` }}
                      >
                        {tr("vence")} {formatDateShort(s.endDate ?? s.startDate)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Eje */}
          <div className="relative ml-40 mt-1 h-5 border-t border-line">
            {ticks.map((t) => (
              <span key={t} className="absolute top-1 -translate-x-1/2 whitespace-nowrap text-[10px] text-ink-muted" style={{ left: `${pct(t)}%` }}>
                {formatDateShort(new Date(t).toISOString().slice(0, 10))}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-brand" /> {tr("Caución de reserva (cubre pagos)")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-emerald-500" /> {tr("Caución del excedente")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-red-500" /> {tr("Pago (egreso)")}
        </span>
        <span>{tr("Pasá el mouse por una caución para ver qué pagos cubre.")}</span>
      </div>
      <p className="min-h-5 text-sm text-ink">{tr(hovered?.reasonText)}</p>
    </div>
  );
}

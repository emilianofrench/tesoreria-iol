"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { Analysis, CashEvent, Plan } from "@/lib/contracts";
import { formatArs, formatArsCompact } from "@/lib/format";
import { tr, tx } from "@/lib/i18n";

const WEEK = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Calendario mensual: cada día es un cuadrado con sus cobros (verde) y pagos (rojo), y el neto del día. */
export function CashCalendar({ plan }: { plan?: Plan }) {
  const [a, setA] = useState<Analysis | null>(null);
  const [idx, setIdx] = useState(0);
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => {
    api.getAnalysis({ silent: true }).then(setA).catch(() => setA(null));
  }, []);

  const byDay = useMemo(() => {
    const m = new Map<string, CashEvent[]>();
    for (const e of a?.events ?? []) m.set(e.businessDate, [...(m.get(e.businessDate) ?? []), e]);
    return m;
  }, [a]);

  const maturities = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of plan?.ladder ?? []) if (s.layer === "reserva" && s.endDate) m.set(s.endDate, (m.get(s.endDate) ?? 0) + s.amount);
    return m;
  }, [plan]);

  if (!a) return null;

  const [y0, m0] = a.asOf.split("-").map(Number);
  const months = [0, 1, 2, 3].map((k) => {
    const t = (m0 - 1) + k;
    return { y: y0 + Math.floor(t / 12), m: t % 12 };
  });
  const { y, m } = months[idx];
  const first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; // lunes = 0
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const monthEvents = a.events.filter((e) => e.businessDate.startsWith(`${y}-${pad(m + 1)}`));
  const inM = monthEvents.filter((e) => e.type === "ingreso").reduce((s, e) => s + e.amount, 0);
  const outM = monthEvents.filter((e) => e.type === "egreso").reduce((s, e) => s + e.amount, 0);
  const selEvents = sel ? byDay.get(sel) ?? [] : [];

  return (
    <div className="mt-3 rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" disabled={idx === 0} onClick={() => setIdx(idx - 1)} className="rounded-full border border-line px-2.5 py-0.5 text-sm disabled:opacity-30" aria-label={tr("Mes anterior")}>
          ‹
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold capitalize text-ink">
            {tr(MONTHS[m])} {y}
          </p>
          <p className="text-[11px] text-ink-muted">
            <span className="text-emerald-700">+{formatArsCompact(inM)}</span> · <span className="text-red-700">−{formatArsCompact(outM)}</span>
          </p>
        </div>
        <button type="button" disabled={idx === months.length - 1} onClick={() => setIdx(idx + 1)} className="rounded-full border border-line px-2.5 py-0.5 text-sm disabled:opacity-30" aria-label={tr("Mes siguiente")}>
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
        {WEEK.map((d) => (
          <div key={d}>{tr(d)}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d === null) return <div key={i} />;
          const date = iso(y, m, d);
          const ev = byDay.get(date) ?? [];
          const net = ev.reduce((s, e) => s + (e.type === "ingreso" ? e.amount : -e.amount), 0);
          const mat = maturities.get(date);
          const past = date < a.asOf;
          const today = date === a.asOf;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSel(sel === date ? null : date)}
              title={tr(ev.map((e) => `${e.type === "ingreso" ? "+" : "−"}${formatArs(e.amount)} ${e.concept}`).join("\n"))}
              className={cn(
                "flex h-16 min-w-0 flex-col rounded-lg border p-1 text-left transition",
                ev.length === 0 ? "border-line/60 bg-canvas/60" : net >= 0 ? "border-emerald-200 bg-emerald-50 hover:border-emerald-400" : "border-red-200 bg-red-50 hover:border-red-400",
                past && "opacity-40",
                today && "ring-2 ring-brand",
                sel === date && "ring-2 ring-iol",
              )}
            >
              <span className="flex items-center justify-between text-[10px] font-semibold text-ink-muted">
                {d}
                {mat ? <span title={tx`Vence caución ${formatArs(mat)}`} className="size-1.5 rounded-full bg-iol" /> : null}
              </span>
              {ev.length > 0 && (
                <>
                  <span className={cn("mt-auto truncate text-[11px] font-bold tabular-nums", net >= 0 ? "text-emerald-700" : "text-red-700")}>
                    {tr(net >= 0 ? "+" : "−")}
                    {tr(formatArsCompact(Math.abs(net)).replace("$ ", "$"))}
                  </span>
                  <span className="hidden truncate text-[9px] text-ink-muted sm:block">
                    {tr(ev[0].concept)}
                    {tr(ev.length > 1 ? ` +${ev.length - 1}` : "")}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
      {sel && (
        <div className="mt-2 rounded-lg bg-canvas p-2 text-xs">
          {selEvents.length === 0 && !maturities.get(sel) ? (
            <p className="text-ink-muted">{tr("Sin movimientos ese día.")}</p>
          ) : (
            <ul className="space-y-0.5">
              {selEvents.map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span className="truncate">{tr(e.concept)}</span>
                  <span className={cn("font-semibold tabular-nums", e.type === "ingreso" ? "text-emerald-700" : "text-red-700")}>
                    {tr(e.type === "ingreso" ? "+" : "−")}
                    {formatArs(e.amount)}
                  </span>
                </li>
              ))}
              {maturities.get(sel) ? (
                <li className="flex justify-between gap-2 text-iol">
                  <span>{tr("Vence caución (vuelve a la cuenta)")}</span>
                  <span className="font-semibold tabular-nums">{formatArs(maturities.get(sel)!)}</span>
                </li>
              ) : null}
            </ul>
          )}
        </div>
      )}
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted">
        <span><span className="mr-1 inline-block size-2 rounded-sm bg-emerald-400" />{tr("Entra más de lo que sale")}</span>
        <span><span className="mr-1 inline-block size-2 rounded-sm bg-red-400" />{tr("Sale más de lo que entra")}</span>
        {maturities.size > 0 && <span><span className="mr-1 inline-block size-2 rounded-full bg-iol" />{tr("Vence una caución")}</span>}
      </p>
    </div>
  );
}

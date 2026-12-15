"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Disclaimer } from "@/components/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import { cn } from "@/lib/cn";
import type { ScenarioChange, ScenarioComparison } from "@/lib/contracts";
import { SCENARIO_LIMITS } from "@/lib/engine/scenario";
import { formatArs, formatArsCompact, formatDate, formatDateShort, formatPct , moneyAxisWidth } from "@/lib/format";
import { ChatCard } from "./cards";
import { tr, tx } from "@/lib/i18n";

const signed = (n: number) => `${n > 0 ? "+" : ""}${formatPct(n)}`;
const NOW = "#8a8f9a";
const THEN = "var(--c-accent)";

/** "¿Y si…?": mueve ventas, gastos y colchón, y compara con la situación de hoy. No guarda nada. */
export function ScenarioCard({ initial }: { initial: ScenarioComparison }) {
  const [change, setChange] = useState<ScenarioChange>(initial.change);
  const [c, setC] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (change === initial.change) return;
    let active = true;
    const t = setTimeout(() => {
      api
        .getScenario(change, { silent: true })
        .then((r) => {
          if (!active) return;
          setC(r);
          setError(null);
        })
        .catch((e: unknown) => active && setError(errorMessage(e)));
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [change, initial.change]);

  const set = (patch: Partial<ScenarioChange>) => setChange((v) => ({ ...v, ...patch }));
  const base: ScenarioChange = { sales: 0, spend: 0, cushionDays: c.current.cushionDays };
  const presets: { label: string; change: ScenarioChange }[] = [
    { label: "Vendo 20 % menos", change: { ...base, sales: -20 } },
    { label: "Gasto 15 % más", change: { ...base, spend: 15 } },
    { label: "Las dos juntas", change: { ...base, sales: -20, spend: 15 } },
    { label: "Volver a hoy", change: base },
  ];
  const { current: a, scenario: b } = c;
  const rows: { label: string; now: string; then: string; worse: boolean; same: boolean }[] = [
    { label: "Días de gastos cubiertos", now: String(a.coveredDays), then: String(b.coveredDays), worse: b.coveredDays < a.coveredDays, same: a.coveredDays === b.coveredDays },
    { label: "Peor saldo en 90 días", now: formatArsCompact(a.minBalance.amount), then: formatArsCompact(b.minBalance.amount), worse: b.minBalance.amount < a.minBalance.amount, same: a.minBalance.amount === b.minBalance.amount },
    { label: "Plata para invertir", now: formatArsCompact(a.layers.reserva + a.layers.excedente), then: formatArsCompact(b.layers.reserva + b.layers.excedente), worse: b.layers.reserva + b.layers.excedente < a.layers.reserva + a.layers.excedente, same: b.layers.reserva + b.layers.excedente === a.layers.reserva + a.layers.excedente },
    { label: "Rendimiento estimado a 3 meses", now: formatArsCompact(a.yield3m), then: formatArsCompact(b.yield3m), worse: b.yield3m < a.yield3m, same: a.yield3m === b.yield3m },
  ];
  const data = a.daily.map((d, i) => ({ date: d.date, now: d.balance, then: b.daily[i]?.balance }));

  return (
    <ChatCard title={tr("Comparador de escenarios")}>
      <div className="@container flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setChange(p.change)}
              className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium transition hover:border-silver hover:bg-canvas"
            >
              {tr(p.label)}
            </button>
          ))}
        </div>
        <div className="grid gap-4 @lg:grid-cols-3">
          <Slider label={tr("Ventas y cobranzas")} value={change.sales} text={signed(change.sales)} limits={SCENARIO_LIMITS.sales} step={5} onChange={(sales) => set({ sales })} />
          <Slider label={tr("Gastos")} value={change.spend} text={signed(change.spend)} limits={SCENARIO_LIMITS.spend} step={5} onChange={(spend) => set({ spend })} />
          <Slider label={tr("Colchón")} value={change.cushionDays} text={tx`${change.cushionDays} días`} limits={SCENARIO_LIMITS.cushionDays} step={5} onChange={(cushionDays) => set({ cushionDays })} />
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{tr(error)}</p>}
        <p role="status" className={cn("rounded-lg px-3 py-2 text-sm font-medium", b.shortfall ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800")}>
          {tr(b.shortfall
            ? tx`Te faltaría plata desde el ${formatDate(b.shortfall.date)}: ${formatArs(Math.abs(b.shortfall.amount))}.`
            : tx`Aguantás los 90 días. El peor momento sería el ${formatDate(b.minBalance.date)}.`)}
        </p>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-right text-xs text-ink-muted">
              <th className="pb-1 text-left font-medium" />
              <th className="pb-1 font-medium">{tr("Hoy")}</th>
              <th className="pb-1 font-medium">{tr("Escenario")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-line text-right">
                <th className="py-2 pr-2 text-left font-normal">{tr(r.label)}</th>
                <td className="tabular py-2 whitespace-nowrap text-ink-muted">{tr(r.now)}</td>
                <td className={cn("tabular py-2 pl-3 font-semibold whitespace-nowrap", !r.same && (r.worse ? "text-red-700" : "text-emerald-700"))}>
                  {!r.same && <span aria-hidden>{tr(r.worse ? "▾ " : "▴ ")}</span>}
                  {tr(r.then)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div>
          <div className="mb-1 flex gap-4 text-xs text-ink-muted">
            <Legend color={NOW} label={tr("Hoy")} />
            <Legend color={THEN} label={tr("Escenario")} />
            <span className="ml-auto">{tr("Saldo sin invertir")}</span>
          </div>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--c-line)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d: string) => formatDateShort(d)} tick={{ fontSize: 11, fill: "var(--c-ink-muted)" }} minTickGap={40} />
                <YAxis tickFormatter={(v: number) => formatArsCompact(v)} tick={{ fontSize: 11, fill: "var(--c-ink-muted)" }} width={moneyAxisWidth()} />
                <Tooltip
                  formatter={(v, name) => [formatArs(Number(v)), tr(name === "now" ? "Hoy" : "Escenario")]}
                  labelFormatter={(d) => formatDate(String(d))}
                  contentStyle={{ borderRadius: 12, borderColor: "var(--c-line)", background: "var(--c-surface)", fontSize: 12 }}
                />
                <ReferenceLine y={0} stroke="var(--c-ink)" strokeOpacity={0.35} />
                <Line type="stepAfter" dataKey="now" stroke={NOW} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="stepAfter" dataKey="then" stroke={THEN} strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <Disclaimer kind="estimate" />
      </div>
    </ChatCard>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className="h-0.5 w-4 rounded" style={{ background: color }} />
      {tr(label)}
    </span>
  );
}

function Slider({ label, value, text, limits, step, onChange }: { label: string; value: number; text: string; limits: readonly [number, number]; step: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between text-xs font-medium text-ink-muted">
        {tr(label)}
        <span className="tabular text-sm font-semibold text-ink">{tr(text)}</span>
      </span>
      <input
        type="range"
        min={limits[0]}
        max={limits[1]}
        step={step}
        value={value}
        aria-valuetext={tr(text)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-6 w-full accent-accent"
      />
    </label>
  );
}

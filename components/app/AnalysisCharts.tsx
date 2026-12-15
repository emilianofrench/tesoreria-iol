"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Analysis } from "@/lib/contracts";
import { formatArs, formatArsCompact, formatDate, formatDateShort , moneyAxisWidth } from "@/lib/format";
import { tr } from "@/lib/i18n";

export function BalanceChart({ a, height = 320 }: { a: Analysis; height?: number }) {
  const data = a.daily.map((d) => ({ date: d.date, balance: d.balance }));
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 24, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="#e2dcea" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d: string) => formatDateShort(d)} tick={{ fontSize: 11, fill: "#6b6178" }} minTickGap={40} />
          <YAxis tickFormatter={(v: number) => formatArsCompact(v)} tick={{ fontSize: 11, fill: "#6b6178" }} width={moneyAxisWidth()} />
          <Tooltip
            formatter={(v) => [formatArs(Number(v)), tr("Saldo")]}
            labelFormatter={(d) => formatDate(String(d))}
            contentStyle={{ borderRadius: 12, borderColor: "#e2dcea", fontSize: 12 }}
          />
          {a.bigOutflows.map((e) => (
            <ReferenceLine
              key={e.id}
              x={e.businessDate}
              stroke="#dc2626"
              strokeDasharray="3 3"
              strokeOpacity={0.6}
              label={{ value: tr(e.concept).split(" ")[0], position: "top", fontSize: 10, fill: "#b91c1c" }}
            />
          ))}
          <ReferenceLine y={0} stroke="#1c1426" strokeOpacity={0.3} />
          <Line type="stepAfter" dataKey="balance" stroke="#141416" strokeWidth={2.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryChart({ a }: { a: Analysis }) {
  const data = a.categories
    .filter((c) => c.type === "egreso")
    .sort((x, y) => y.monthlyAverage - x.monthlyAverage)
    .map((c) => ({ name: tr(c.category.charAt(0).toUpperCase() + c.category.slice(1)), value: c.monthlyAverage }));
  if (!data.length) return <p className="text-sm text-ink-muted">{tr("Cargá el flujo de caja para ver las categorías.")}</p>;
  return (
    <div style={{ height: Math.max(180, data.length * 44) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <XAxis type="number" tickFormatter={(v: number) => formatArsCompact(v)} tick={{ fontSize: 11, fill: "#6b6178" }} />
          <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 12, fill: "#1c1426" }} />
          <Tooltip formatter={(v) => [formatArs(Number(v)), tr("Promedio mensual")]} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
          <Bar dataKey="value" fill="#141416" radius={[0, 6, 6, 0]} barSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

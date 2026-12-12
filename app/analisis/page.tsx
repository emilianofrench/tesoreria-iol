"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FlowSteps } from "@/components/app/FlowSteps";
import { MissingData, PageLoading } from "@/components/app/MissingData";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, CardHeader, Kpi, MoneyText } from "@/components/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import type { Analysis, CalendarRow } from "@/lib/contracts";
import { formatArs, formatArsCompact, formatDate, formatDateShort } from "@/lib/format";
import { isMissingData, useApi } from "@/lib/use-api";

export default function AnalisisPage() {
  const router = useRouter();
  const analysis = useApi(() => api.getAnalysis({ silent: true }));
  const calendar = useApi(() => api.getCalendar({ silent: true }));
  const [planning, setPlanning] = useState(false);

  if (analysis.loading) return <PageLoading />;
  if (analysis.error || !analysis.data) {
    return (
      <div className="flex flex-col gap-6">
        <FlowSteps current={2} />
        <PageHeader title="Análisis del flujo" />
        {isMissingData(analysis.error) ? (
          <MissingData message={errorMessage(analysis.error)} href="/datos" cta="Cargar datos" />
        ) : (
          <Alert tone="danger" title="No pudimos calcular el análisis">
            {errorMessage(analysis.error)}
          </Alert>
        )}
      </div>
    );
  }

  const a = analysis.data;
  const recurrenceByRow = new Map<number, CalendarRow["recurrencia"]>(
    (calendar.data?.rows ?? []).map((r) => [r.rowNumber, r.recurrencia]),
  );

  async function buildPlan() {
    setPlanning(true);
    try {
      await api.createPlan();
      router.push("/plan");
    } catch {
      setPlanning(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={2} />
      <PageHeader
        title="Análisis del flujo"
        subtitle={`Saldo proyectado a ${a.horizonDays} días sin invertir nada, desde el ${formatDate(a.asOf)}.`}
        actions={
          <Button size="lg" loading={planning} onClick={buildPlan}>
            Armar plan
          </Button>
        }
      />

      {a.shortfalls.length > 0 && (
        <Alert tone="danger" title={`Te falta plata el día ${formatDate(a.shortfalls[0].date)}`}>
          El saldo proyectado queda en {formatArs(a.shortfalls[0].amount)}
          {a.shortfalls.length > 1 ? ` y hay ${a.shortfalls.length} días en negativo.` : "."}
        </Alert>
      )}

      <Card>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Saldo inicial" value={<MoneyText amount={a.startingBalance} compact />} hint="IOL T0 + caja declarada" />
          <Kpi label={`Ingresos ${a.horizonDays} d`} value={<MoneyText amount={a.totals.inflows} compact />} tone="success" />
          <Kpi label={`Egresos ${a.horizonDays} d`} value={<MoneyText amount={a.totals.outflows} compact />} tone="danger" />
          <Kpi label="Neto" value={<MoneyText amount={a.totals.net} compact signed />} />
          <Kpi label="Gasto diario prom." value={<MoneyText amount={a.dailyAverageSpend} compact />} />
          <Kpi
            label="Peor día"
            value={<MoneyText amount={a.minBalance.amount} compact />}
            hint={formatDate(a.minBalance.date)}
            tone={a.minBalance.amount < 0 ? "danger" : "default"}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="Saldo diario proyectado" subtitle="Las líneas punteadas marcan los egresos grandes (aguinaldo, sueldos, proveedores…)." />
        <BalanceChart a={a} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" padding="none">
          <div className="px-5 pt-5">
            <CardHeader title="Ingresos y egresos detectados" subtitle={`${a.events.length} movimientos con las recurrencias expandidas`} />
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-canvas">
                <tr className="text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th className="px-5 py-2 font-medium">Fecha</th>
                  <th className="px-3 py-2 font-medium">Concepto</th>
                  <th className="px-3 py-2 font-medium" />
                  <th className="px-5 py-2 text-right font-medium">Monto</th>
                </tr>
              </thead>
              <tbody>
                {a.events.map((e) => {
                  const rec = recurrenceByRow.get(e.sourceRow);
                  return (
                    <tr key={e.id} className="border-t border-line/60">
                      <td className="tabular px-5 py-2 whitespace-nowrap">
                        {formatDateShort(e.businessDate)}
                        {e.businessDate !== e.date && (
                          <span className="ml-1 text-xs text-ink-muted" title={`Fecha original ${formatDate(e.date)}: se corrió al día hábil`}>
                            (orig. {formatDate(e.date).slice(0, 5)})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">{e.concept}</td>
                      <td className="px-3 py-2">{rec && <Badge tone="brand">{rec === "unica" ? "única" : rec}</Badge>}</td>
                      <td className="px-5 py-2 text-right">
                        <MoneyText amount={e.type === "egreso" ? -e.amount : e.amount} signed />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Gasto mensual por categoría" subtitle="Promedio de los meses cargados" />
          <CategoryChart a={a} />
        </Card>
      </div>
    </div>
  );
}

function BalanceChart({ a }: { a: Analysis }) {
  const data = a.daily.map((d) => ({ date: d.date, balance: d.balance }));
  return (
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 24, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="#e2dcea" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d: string) => formatDateShort(d)} tick={{ fontSize: 11, fill: "#6b6178" }} minTickGap={40} />
          <YAxis tickFormatter={(v: number) => formatArsCompact(v)} tick={{ fontSize: 11, fill: "#6b6178" }} width={70} />
          <Tooltip
            formatter={(v) => [formatArs(Number(v)), "Saldo"]}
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
              label={{ value: e.concept.split(" ")[0], position: "top", fontSize: 10, fill: "#b91c1c" }}
            />
          ))}
          <ReferenceLine y={0} stroke="#1c1426" strokeOpacity={0.3} />
          <Line type="stepAfter" dataKey="balance" stroke="#6a2bb8" strokeWidth={2.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function CategoryChart({ a }: { a: Analysis }) {
  const data = a.categories
    .filter((c) => c.type === "egreso")
    .sort((x, y) => y.monthlyAverage - x.monthlyAverage)
    .map((c) => ({ name: c.category.charAt(0).toUpperCase() + c.category.slice(1), value: c.monthlyAverage }));
  if (!data.length) return <p className="text-sm text-ink-muted">Cargá el flujo de caja para ver las categorías.</p>;
  return (
    <div style={{ height: Math.max(180, data.length * 44) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <XAxis type="number" tickFormatter={(v: number) => formatArsCompact(v)} tick={{ fontSize: 11, fill: "#6b6178" }} />
          <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 12, fill: "#1c1426" }} />
          <Tooltip formatter={(v) => [formatArs(Number(v)), "Promedio mensual"]} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
          <Bar dataKey="value" fill="#6a2bb8" radius={[0, 6, 6, 0]} barSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BalanceChart, CategoryChart } from "@/components/app/AnalysisCharts";
import { FlowSteps } from "@/components/app/FlowSteps";
import { MissingData, PageLoading } from "@/components/app/MissingData";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, CardHeader, Kpi, MoneyText } from "@/components/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import type { CalendarRow } from "@/lib/contracts";
import { formatArs, formatDate, formatDateShort } from "@/lib/format";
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" padding="none">
          <div className="px-5 pt-5">
            <CardHeader title="Ingresos y egresos detectados" subtitle={`${a.events.length} movimientos con las recurrencias expandidas`} />
          </div>
          <div className="max-h-[420px] overflow-auto">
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

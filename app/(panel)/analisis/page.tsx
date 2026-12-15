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
import { tr, tx } from "@/lib/i18n";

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
        <PageHeader title={tr("Análisis del flujo")} />
        {isMissingData(analysis.error) ? (
          <MissingData message={errorMessage(analysis.error)} href="/datos" cta={tr("Cargar datos")} />
        ) : (
          <Alert tone="danger" title={tr("No pudimos calcular el análisis")}>
            {tr(errorMessage(analysis.error))}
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
        title={tr("Análisis del flujo")}
        subtitle={tx`Saldo proyectado a ${a.horizonDays} días sin invertir nada, desde el ${formatDate(a.asOf)}.`}
        actions={
          <Button size="lg" loading={planning} onClick={buildPlan}>
            {tr("Armar plan")}
          </Button>
        }
      />

      {a.shortfalls.length > 0 && (
        <Alert tone="danger" title={tx`Te falta plata el día ${formatDate(a.shortfalls[0].date)}`}>
          {tr("El saldo proyectado queda en")} {formatArs(a.shortfalls[0].amount)}
          {tr(a.shortfalls.length > 1 ? tx` y hay ${a.shortfalls.length} días en negativo.` : ".")}
        </Alert>
      )}

      <Card>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label={tr("Saldo inicial")} value={<MoneyText amount={a.startingBalance} compact />} hint={tr("IOL T0 + caja declarada")} />
          <Kpi label={tx`Ingresos ${a.horizonDays} d`} value={<MoneyText amount={a.totals.inflows} compact />} tone="success" />
          <Kpi label={tx`Egresos ${a.horizonDays} d`} value={<MoneyText amount={a.totals.outflows} compact />} tone="danger" />
          <Kpi label={tr("Neto")} value={<MoneyText amount={a.totals.net} compact signed />} />
          <Kpi label={tr("Gasto diario prom.")} value={<MoneyText amount={a.dailyAverageSpend} compact />} />
          <Kpi
            label={tr("Peor día")}
            value={<MoneyText amount={a.minBalance.amount} compact />}
            hint={formatDate(a.minBalance.date)}
            tone={a.minBalance.amount < 0 ? "danger" : "default"}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title={tr("Saldo diario proyectado")} subtitle={tr("Las líneas punteadas marcan los egresos grandes (aguinaldo, sueldos, proveedores…).")} />
        <BalanceChart a={a} />
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" padding="none">
          <div className="px-5 pt-5">
            <CardHeader title={tr("Ingresos y egresos detectados")} subtitle={tx`${a.events.length} movimientos con las recurrencias expandidas`} />
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-canvas">
                <tr className="text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th className="px-5 py-2 font-medium">{tr("Fecha")}</th>
                  <th className="px-3 py-2 font-medium">{tr("Concepto")}</th>
                  <th className="px-3 py-2 font-medium" />
                  <th className="px-5 py-2 text-right font-medium">{tr("Monto")}</th>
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
                          <span className="ml-1 text-xs text-ink-muted" title={tx`Fecha original ${formatDate(e.date)}: se corrió al día hábil`}>
                            {tr("(orig.")} {tr(formatDate(e.date).slice(0, 5))})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">{tr(e.concept)}</td>
                      <td className="px-3 py-2">{rec && <Badge tone="brand">{tr(rec === "unica" ? "única" : rec)}</Badge>}</td>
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
          <CardHeader title={tr("Gasto mensual por categoría")} subtitle={tr("Promedio de los meses cargados")} />
          <CategoryChart a={a} />
        </Card>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { FlowSteps } from "@/components/app/FlowSteps";
import { Markdown } from "@/components/app/Markdown";
import { MissingData, PageLoading } from "@/components/app/MissingData";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, CardHeader, Disclaimer, Kpi, LinkButton, SkeletonText, buttonClasses } from "@/components/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import type { ExplainResponse } from "@/lib/contracts";
import { trackEvent } from "@/lib/events";
import { formatArs, formatDate } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { BondsSection } from "@/components/app/BondsSection";
import { LayersBar, LAYERS, ProjectionCard, SuggestionCard } from "@/components/app/PlanWidgets";
import { LadderGantt } from "@/components/app/LadderGantt";
import { tr, tx } from "@/lib/i18n";

export default function PlanPage() {
  const plan = useApi(() => api.getPlan({ silent: true }));
  const [recalculating, setRecalculating] = useState(false);

  async function recalc() {
    setRecalculating(true);
    try {
      plan.setData(await api.createPlan());
    } catch {
      /* toast */
    } finally {
      setRecalculating(false);
    }
  }

  if (plan.loading) return <PageLoading />;
  if (plan.error || !plan.data) {
    return (
      <div className="flex flex-col gap-6">
        <FlowSteps current={3} />
        <PageHeader title={tr("Plan de tesorería")} />
        {plan.error ? (
          <Alert tone="danger" title={tr("No pudimos leer el plan")}>
            {tr(errorMessage(plan.error))}
          </Alert>
        ) : (
          <MissingData message={tr("Todavía no armaste un plan. Revisá el análisis y tocá “Armar plan”.")} href="/analisis" cta={tr("Ir al análisis")} />
        )}
      </div>
    );
  }

  const p = plan.data;
  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={3} />
      <PageHeader
        title={tr("Plan de tesorería")}
        subtitle={tx`Calculado el ${formatDate(p.asOf)}. La IA explica; el código calcula; vos aprobás.`}
        actions={
          <>
            <Button variant="secondary" loading={recalculating} onClick={recalc}>
              {tr("Recalcular")}
            </Button>
            <a href={api.planIcsUrl} download onClick={() => trackEvent("calendario_ics")} className={buttonClasses("secondary")}>
              {tr("Llevar a mi calendario")}
            </a>
            <LinkButton href="/informe" variant="secondary">
              {tr("Exportar PDF")}
            </LinkButton>
            <LinkButton href="/operar">{tr("Ir a operar (")}{p.operations.length} {tr("de hoy)")}</LinkButton>
          </>
        }
      />

      {p.warnings.map((w) => (
        <Alert key={w} tone="warning">
          {tr(w)}
        </Alert>
      ))}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card tone="lavender" padding="lg" className="flex flex-col justify-between gap-4">
          <Kpi size="hero" label={tr("Días de gastos cubiertos")} value={p.coveredDays} hint={tr("con la caja actual y el plan, sin contar nuevos ingresos")} />
          <Disclaimer kind="advice" />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title={tr("Tres capas")} subtitle={tx`Total ${formatArs(LAYERS.reduce((s, l) => s + p.layers[l.id], 0))}`} />
          <LayersBar plan={p} />
        </Card>
      </div>

      <Card>
        <CardHeader
          title={tr("Escalera de cauciones")}
          subtitle={tr("Cada caución vence al menos un día hábil antes del pago que cubre. Nunca se invierte plata que hace falta antes.")}
        />
        <LadderGantt ladder={p.ladder} payments={p.payments} />
      </Card>

      <Card>
        <CardHeader title={tr("Sugerencias")} subtitle={tr("Montos, plazos y tasas calculados por el motor con las tasas de IOL.")} />
        <div className="grid gap-3 md:grid-cols-2">
          {p.suggestions.map((s) => (
            <SuggestionCard key={s.id} s={s} />
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <ProjectionCard plan={p} />
        <ExplanationCard planId={p.id} />
      </div>

      <BondsSection planId={p.id} />

      <div className="flex justify-end">
        <LinkButton href="/operar" size="lg">
          {tr("Ir a operar (")}{p.operations.length} {tr("operaciones de hoy)")}
        </LinkButton>
      </div>
    </div>
  );
}

function ExplanationCard({ planId }: { planId: string }) {
  // El resultado queda asociado al plan que lo pidió (con un plan nuevo vuelve a "cargando" solo).
  const [state, setState] = useState<{ planId: string; res?: ExplainResponse; error?: string } | null>(null);
  const current = state?.planId === planId ? state : null;
  const res = current?.res ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    let active = true;
    api
      .explainPlan(planId, { silent: true })
      .then((r) => active && setState({ planId, res: r }))
      .catch((e: unknown) => active && setState({ planId, error: errorMessage(e) }));
    return () => {
      active = false;
    };
  }, [planId]);

  return (
    <Card>
      <CardHeader
        title={tr("Qué propone TesorerIA")}
        subtitle={tr("Redactado por IA a partir del plan. No cambia ningún número.")}
        action={res && <Badge tone="brand">{tr(res.model)}</Badge>}
      />
      {error ? <Alert tone="warning">{tr(error)}</Alert> : res ? <Markdown text={tr(res.explanation)} /> : <SkeletonText lines={6} />}
      <Disclaimer className="mt-4" />
    </Card>
  );
}

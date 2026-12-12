"use client";

import { useEffect, useState } from "react";
import { FlowSteps } from "@/components/app/FlowSteps";
import { Markdown } from "@/components/app/Markdown";
import { MissingData, PageLoading } from "@/components/app/MissingData";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, CardHeader, Disclaimer, Kpi, LinkButton, MoneyText, RateText, SkeletonText } from "@/components/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import type { ExplainResponse, Instrument, Layer, Plan, Suggestion } from "@/lib/contracts";
import { formatArs, formatArsCompact, formatDate } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { BondsSection } from "./BondsSection";
import { LadderGantt } from "./LadderGantt";

const LAYERS: { id: Layer; label: string; hint: string; color: string }[] = [
  { id: "liquidez", label: "Liquidez", hint: "Colchón disponible en el día", color: "bg-sky-500" },
  { id: "reserva", label: "Reserva", hint: "Escalera de cauciones hasta cada pago", color: "bg-brand" },
  { id: "excedente", label: "Excedente", hint: "Lo que no se necesita en 90 días", color: "bg-emerald-500" },
];

const INSTRUMENT_LABEL: Record<Instrument, string> = {
  efectivo: "Efectivo",
  caucion: "Caución",
  fci_mm: "FCI money market",
  fci_rf: "FCI renta fija",
  bono: "Bono / letra",
};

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
        <PageHeader title="Plan de tesorería" />
        {plan.error ? (
          <Alert tone="danger" title="No pudimos leer el plan">
            {errorMessage(plan.error)}
          </Alert>
        ) : (
          <MissingData message="Todavía no armaste un plan. Revisá el análisis y tocá “Armar plan”." href="/analisis" cta="Ir al análisis" />
        )}
      </div>
    );
  }

  const p = plan.data;
  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={3} />
      <PageHeader
        title="Plan de tesorería"
        subtitle={`Calculado el ${formatDate(p.asOf)}. La IA explica; el código calcula; vos aprobás.`}
        actions={
          <>
            <Button variant="secondary" loading={recalculating} onClick={recalc}>
              Recalcular
            </Button>
            <LinkButton href="/operar">Ir a operar ({p.operations.length} de hoy)</LinkButton>
          </>
        }
      />

      {p.warnings.map((w) => (
        <Alert key={w} tone="warning">
          {w}
        </Alert>
      ))}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card tone="lavender" padding="lg" className="flex flex-col justify-between gap-4">
          <Kpi size="hero" label="Días de gastos cubiertos" value={p.coveredDays} hint="con la caja actual y el plan, sin contar nuevos ingresos" />
          <Disclaimer kind="advice" />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Tres capas" subtitle={`Total ${formatArs(LAYERS.reduce((s, l) => s + p.layers[l.id], 0))}`} />
          <LayersBar plan={p} />
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Escalera de cauciones"
          subtitle="Cada caución vence al menos un día hábil antes del pago que cubre. Nunca se invierte plata que hace falta antes."
        />
        <LadderGantt ladder={p.ladder} payments={p.payments} />
      </Card>

      <Card>
        <CardHeader title="Sugerencias" subtitle="Montos, plazos y tasas calculados por el motor con las tasas de IOL." />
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
          Ir a operar ({p.operations.length} operaciones de hoy)
        </LinkButton>
      </div>
    </div>
  );
}

function LayersBar({ plan }: { plan: Plan }) {
  const total = LAYERS.reduce((s, l) => s + plan.layers[l.id], 0) || 1;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-10 w-full overflow-hidden rounded-xl">
        {LAYERS.map((l) => {
          const share = plan.layers[l.id] / total;
          return (
            <div
              key={l.id}
              className={`${l.color} flex items-center justify-center text-xs font-semibold text-white`}
              style={{ width: `${share * 100}%`, minWidth: share > 0 ? 6 : 0 }}
              title={`${l.label}: ${formatArs(plan.layers[l.id])}`}
            >
              {share > 0.08 && `${Math.round(share * 100)} %`}
            </div>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {LAYERS.map((l) => (
          <div key={l.id} className="flex gap-2.5">
            <span className={`${l.color} mt-1 size-3 shrink-0 rounded`} />
            <div>
              <p className="text-sm font-semibold">{l.label}</p>
              <p className="tabular text-lg font-semibold">{formatArsCompact(plan.layers[l.id])}</p>
              <p className="text-xs text-ink-muted">{l.hint}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SuggestionCard({ s }: { s: Suggestion }) {
  const layer = LAYERS.find((l) => l.id === s.layer)!;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${layer.color} size-2.5 rounded-full`} />
        <span className="text-sm font-semibold">{INSTRUMENT_LABEL[s.instrument]}</span>
        <Badge>{layer.label}</Badge>
        {s.operationId && <Badge tone="brand">Se ejecuta hoy</Badge>}
        {s.reason === "SPLIT_BY_LIMIT" && <Badge tone="warning">Tramo por tope</Badge>}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <MoneyText amount={s.amount} className="text-xl font-semibold" />
        <RateText tna={s.tna} source={s.tnaSource} className="text-sm" />
        {s.days !== undefined && <span className="text-sm text-ink-muted">{s.days} días</span>}
      </div>
      <p className="text-xs text-ink-muted">
        {formatDate(s.startDate)}
        {s.endDate ? ` → ${formatDate(s.endDate)}` : ""} · interés estimado <MoneyText amount={s.estimatedInterest} />
      </p>
      <p className="text-sm">{s.reasonText}</p>
    </div>
  );
}

function ProjectionCard({ plan }: { plan: Plan }) {
  const maxOpt = Math.max(...plan.projection.map((x) => x.optimistic), 1);
  return (
    <Card>
      <CardHeader title="Proyección del rendimiento" subtitle="Rango pesimista – optimista; la marca es el escenario base." />
      <div className="flex flex-col gap-5">
        {plan.projection.map((pt) => (
          <div key={pt.months}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="font-semibold">{pt.months} meses</span>
              <span className="tabular text-ink-muted">
                {formatArsCompact(pt.pessimistic)} – {formatArsCompact(pt.optimistic)}
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-canvas">
              <div
                className="absolute inset-y-0 rounded-full bg-brand/30"
                style={{ left: `${(pt.pessimistic / maxOpt) * 100}%`, right: `${100 - (pt.optimistic / maxOpt) * 100}%` }}
              />
              <div className="absolute -inset-y-1 w-1 rounded bg-brand" style={{ left: `${(pt.base / maxOpt) * 100}%` }} title="base" />
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Base: <MoneyText amount={pt.base} />
            </p>
          </div>
        ))}
      </div>
      <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
        Proyección: {plan.projectionDisclaimer}. Las tasas cambian; no es asesoramiento financiero.
      </p>
    </Card>
  );
}

function ExplanationCard({ planId }: { planId: string }) {
  const [res, setRes] = useState<ExplainResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setRes(null);
    setError(null);
    api
      .explainPlan(planId, { silent: true })
      .then((r) => active && setRes(r))
      .catch((e: unknown) => active && setError(errorMessage(e)));
    return () => {
      active = false;
    };
  }, [planId]);

  return (
    <Card>
      <CardHeader
        title="Qué propone tu tesorero"
        subtitle="Redactado por IA a partir del plan. No cambia ningún número."
        action={res && <Badge tone="brand">{res.model}</Badge>}
      />
      {error ? <Alert tone="warning">{error}</Alert> : res ? <Markdown text={res.explanation} /> : <SkeletonText lines={6} />}
      <Disclaimer className="mt-4" />
    </Card>
  );
}

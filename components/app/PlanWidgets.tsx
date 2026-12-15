import { Badge, Card, CardHeader, MoneyText, RateText } from "@/components/ui";
import type { Instrument, Layer, Plan, Suggestion } from "@/lib/contracts";
import { formatArs, formatArsCompact, formatDate, formatPct } from "@/lib/format";
import { tr } from "@/lib/i18n";

export const LAYERS: { id: Layer; label: string; hint: string; color: string }[] = [
  { id: "liquidez", label: "Liquidez", hint: "Colchón disponible en el día", color: "bg-sky-500 text-white" },
  { id: "reserva", label: "Reserva", hint: "Escalera de cauciones hasta cada pago", color: "bg-brand text-on-brand" },
  { id: "excedente", label: "Excedente", hint: "Lo que no se necesita en 90 días", color: "bg-emerald-500 text-white" },
];

export const INSTRUMENT_LABEL: Record<Instrument, string> = {
  efectivo: "Efectivo",
  caucion: "Caución",
  fci_mm: "FCI money market",
  fci_rf: "FCI renta fija",
  bono: "Bono / letra",
  acciones: "Acciones / CEDEARs",
};

export function LayersBar({ plan }: { plan: Plan }) {
  const total = LAYERS.reduce((s, l) => s + plan.layers[l.id], 0) || 1;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-10 w-full overflow-hidden rounded-xl">
        {LAYERS.map((l) => {
          const share = plan.layers[l.id] / total;
          return (
            <div
              key={l.id}
              className={`${l.color} flex items-center justify-center text-xs font-semibold`}
              style={{ width: `${share * 100}%`, minWidth: share > 0 ? 6 : 0 }}
              title={tr(`${l.label}: ${formatArs(plan.layers[l.id])}`)}
            >
              {share > 0.08 && formatPct(Math.round(share * 100))}
            </div>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {LAYERS.map((l) => (
          <div key={l.id} className="flex gap-2.5">
            <span className={`${l.color} mt-1 size-3 shrink-0 rounded`} />
            <div>
              <p className="text-sm font-semibold">{tr(l.label)}</p>
              <p className="tabular text-lg font-semibold">{formatArsCompact(plan.layers[l.id])}</p>
              <p className="text-xs text-ink-muted">{tr(l.hint)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SuggestionCard({ s }: { s: Suggestion }) {
  const layer = LAYERS.find((l) => l.id === s.layer)!;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${layer.color} size-2.5 rounded-full`} />
        <span className="text-sm font-semibold">{tr(INSTRUMENT_LABEL[s.instrument])}</span>
        <Badge>{tr(layer.label)}</Badge>
        {s.operationId && <Badge tone="brand">{tr("Se ejecuta hoy")}</Badge>}
        {s.reason === "SPLIT_BY_LIMIT" && <Badge tone="warning">{tr("Tramo por tope")}</Badge>}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <MoneyText amount={s.amount} className="text-xl font-semibold" />
        <RateText tna={s.tna} source={s.tnaSource} className="text-sm" />
        {s.days !== undefined && <span className="text-sm text-ink-muted">{s.days} {tr("días")}</span>}
      </div>
      <p className="text-xs text-ink-muted">
        {formatDate(s.startDate)}
        {tr(s.endDate ? ` → ${formatDate(s.endDate)}` : "")} {tr("· interés estimado")} <MoneyText amount={s.estimatedInterest} />
      </p>
      <p className="text-sm">{tr(s.reasonText)}</p>
    </div>
  );
}

export function ProjectionCard({ plan }: { plan: Plan }) {
  const maxOpt = Math.max(...plan.projection.map((x) => x.optimistic), 1);
  return (
    <Card>
      <CardHeader title={tr("Proyección del rendimiento")} subtitle={tr("Rango pesimista – optimista; la marca es el escenario base.")} />
      <div className="flex flex-col gap-5">
        {plan.projection.map((pt) => (
          <div key={pt.months}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="font-semibold">{pt.months} {tr("meses")}</span>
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
              {tr("Base:")} <MoneyText amount={pt.base} />
            </p>
          </div>
        ))}
      </div>
      <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
        {tr("Proyección:")} {tr(plan.projectionDisclaimer)}{tr(". Las tasas cambian; no es asesoramiento financiero.")}
      </p>
    </Card>
  );
}


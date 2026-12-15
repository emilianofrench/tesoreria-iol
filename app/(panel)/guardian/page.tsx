"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, CardHeader, Disclaimer, LinkButton, MoneyText } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { GuardianAction, GuardianResult } from "@/lib/contracts";
import { formatArs, formatDate, formatDateShort, formatTna } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { tr, tx } from "@/lib/i18n";

const SOURCE_LABEL: Record<GuardianAction["source"], string> = {
  efectivo_t0: "Efectivo disponible (T0)",
  fci_rescate: "Rescate del FCI money market",
  excedente_libre: "Excedente libre",
};

/** Próximo día de semana (sin feriados: el back corre la fecha si hace falta), en hora de Buenos Aires. */
function nextWeekday(): string {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  const [y, m, d] = today.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  do dt.setUTCDate(dt.getUTCDate() + 1);
  while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6);
  return dt.toISOString().slice(0, 10);
}

const noSubscribe = () => () => {};

export default function GuardianPage() {
  const plan = useApi(() => api.getPlan({ silent: true }));
  const [amount, setAmount] = useState(5_000_000);
  // Fecha por defecto: el próximo día hábil según el reloj del navegador ("" en el servidor, sin desajuste
  // de hidratación). Si el usuario la cambia, manda lo suyo.
  const defaultDate = useSyncExternalStore(noSubscribe, nextWeekday, () => "");
  const [pickedDate, setDate] = useState<string | null>(null);
  const date = pickedDate ?? defaultDate;
  const [concept, setConcept] = useState("Pago imprevisto a proveedor");
  const [result, setResult] = useState<GuardianResult | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      setResult(await api.runGuardian({ amount, date, concept: concept || undefined }));
    } catch {
      /* toast */
    } finally {
      setLoading(false);
    }
  }

  const untouched = (result?.untouchedCauciones ?? [])
    .map((id) => plan.data?.suggestions.find((s) => s.id === id))
    .filter((s) => s !== undefined);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={tr("Guardián de liquidez")}
        subtitle={tr("¿Apareció un pago que no estaba en el calendario? El guardián busca la fuente más barata y nunca rompe una caución.")}
      />

      {!plan.loading && !plan.data && (
        <Alert tone="warning" title={tr("Todavía no hay plan")} action={<LinkButton href="/analisis" size="sm">{tr("Armar plan")}</LinkButton>}>
          {tr("El guardián trabaja sobre el plan vigente.")}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title={tr("Pago imprevisto")} />
          <form onSubmit={submit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{tr("Monto")}</span>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(Math.max(0, Math.round(Number(e.target.value))))}
                className={inputCls}
              />
              <span className="text-xs text-ink-muted">{formatArs(amount)}</span>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{tr("Fecha del pago")}</span>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{tr("Concepto")}</span>
              <input value={concept} onChange={(e) => setConcept(e.target.value)} className={inputCls} />
            </label>
            <Button type="submit" size="lg" loading={loading} disabled={amount <= 0 || !date || !plan.data}>
              {tr("¿Me alcanza?")}
            </Button>
          </form>
        </Card>

        <div className="flex flex-col gap-4 lg:col-span-3">
          {!result && (
            <Card className="flex min-h-48 items-center justify-center text-center text-sm text-ink-muted">
              {tr("Cargá el pago y el guardián recalcula el saldo día por día.")}
            </Card>
          )}
          {result && (
            <>
              <Card tone={result.covered ? "default" : "default"} className={cn("border-2", result.covered ? "border-emerald-300" : "border-red-300")}>
                <div className="flex items-center gap-4">
                  <span
                    className={cn(
                      "flex size-14 shrink-0 items-center justify-center rounded-full text-2xl font-bold text-white",
                      result.covered ? "bg-emerald-500" : "bg-red-500",
                    )}
                    aria-hidden
                  >
                    {tr(result.covered ? "✓" : "!")}
                  </span>
                  <div>
                    <p className="text-xl font-semibold">{tr(result.covered ? "Cubierto" : result.shortfall <= 0 ? "No llega a tiempo" : tx`Faltan ${formatArs(result.shortfall)}`)}</p>
                    <p className="text-sm text-ink-muted">{tr(result.message)}</p>
                  </div>
                </div>
                <p className="mt-4 text-sm">
                  {tr("Nuevo saldo mínimo:")} <MoneyText amount={result.newMinBalance.amount} className="font-semibold" /> {tr("el")}{" "}
                  {formatDate(result.newMinBalance.date)}.
                </p>
              </Card>

              <Card>
                <CardHeader title={tr("Acciones propuestas")} subtitle={tr("Ordenadas de la más barata a la más cara.")} />
                {result.actions.length === 0 && <p className="text-sm text-ink-muted">{tr("No hace falta mover nada.")}</p>}
                <ol className="flex flex-col gap-3">
                  {result.actions.map((a) => (
                    <li key={a.order} className="flex flex-wrap items-center gap-4 rounded-xl border border-line p-4">
                      <span className="flex size-8 items-center justify-center rounded-full bg-lavender text-sm font-bold text-brand">{a.order}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{tr(SOURCE_LABEL[a.source])}</p>
                        <p className="text-sm text-ink-muted">
                          <MoneyText amount={a.amount} className="font-medium text-ink" /> {tr("· llega el")} {formatDateShort(a.availableOn)} ·{" "}
                          {tr("costo estimado")} <MoneyText amount={a.cost} /> {tr("de interés que se deja de ganar")}
                        </p>
                      </div>
                      <Badge tone={a.arrivesInTime ? "success" : "danger"} dot>
                        {tr(a.arrivesInTime ? "Llega a tiempo" : "No llega a tiempo")}
                      </Badge>
                      {a.operationId && (
                        <LinkButton href={`/operar?op=${encodeURIComponent(a.operationId)}`}>{tr("Preparar rescate")}</LinkButton>
                      )}
                    </li>
                  ))}
                </ol>
                {result.actions.some((a) => a.operationId) && (
                  <p className="mt-3 text-xs text-ink-muted">
                    {tr("El rescate se ejecuta desde Operaciones, con tu confirmación en IOL (por tramos según el tope por operación).")}
                  </p>
                )}
              </Card>

              {result.untouchedCauciones.length > 0 && (
                <Card>
                  <CardHeader title={tr("Cauciones que no se tocan")} subtitle={tr("Nunca se cancela una caución: siguen cubriendo los pagos del calendario.")} />
                  <ul className="flex flex-wrap gap-2">
                    {untouched.length
                      ? untouched.map((s) => (
                          <li key={s.id}>
                            <Badge tone="brand">
                              🔒 {formatArs(s.amount)} {tr("· vence")} {tr(s.endDate ? formatDateShort(s.endDate) : "—")}
                              {tr(s.tna !== null ? ` · ${formatTna(s.tna)}` : "")}
                            </Badge>
                          </li>
                        ))
                      : result.untouchedCauciones.map((id) => (
                          <li key={id}>
                            <Badge tone="brand">🔒 {tr(id)}</Badge>
                          </li>
                        ))}
                  </ul>
                </Card>
              )}
              <Disclaimer />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BalanceChart } from "@/components/app/AnalysisCharts";
import { LadderGantt } from "@/components/app/LadderGantt";
import { LayersBar, ProjectionCard } from "@/components/app/PlanWidgets";
import { Badge, Button, Disclaimer, MoneyText } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type {
  Analysis,
  CalendarRow,
  CompanyProfile,
  GuardianAction,
  GuardianResult,
  LateCollectionResult,
  MarketSnapshot,
  Plan,
  RowError,
  TreasuryPolicy,
} from "@/lib/contracts";
import { formatArs, formatArsCompact, formatDate, formatDateShort, formatTna } from "@/lib/format";
import { tr, tx } from "@/lib/i18n";

/** Marco común de las tarjetas que muestra el tesorero dentro del chat. */
export function ChatCard({ title, children, className }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("w-full rounded-2xl border border-line bg-surface p-4 shadow-sm", className)}>
      {title && <p className="mb-3 text-sm font-semibold">{tr(title)}</p>}
      {children}
    </div>
  );
}

const inputCls =
  "h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-ink-muted">{tr(label)}</span>
      {children}
      {hint && <span className="text-[11px] text-ink-muted">{tr(hint)}</span>}
    </label>
  );
}

// ─────────── Empresa y política ───────────


export function CompanyFormCard({ initialCash = 0, onSaved }: { initialCash?: number; onSaved: (company: CompanyProfile, policy: TreasuryPolicy, warnings: string[]) => void }) {
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [policy, setPolicy] = useState<TreasuryPolicy | null>(null);
  const [market, setMarket] = useState<MarketSnapshot | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [advanced, setAdvanced] = useState(false);

  useEffect(() => {
    void (async () => {
      const [existing, defaults] = await Promise.all([api.getOnboarding({ silent: true }).catch(() => null), api.getOnboardingDefaults()]);
      setCompany(existing?.company ?? { name: "", sector: "", declaredCash: initialCash });
      setPolicy(existing?.policy ?? defaults);
    })();
    api.getMarket({ silent: true }).then(setMarket).catch(() => undefined);
  }, [initialCash]);

  if (!company || !policy) return <ChatCard><p className="text-sm text-ink-muted">{tr("Cargando…")}</p></ChatCard>;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!company || !policy) return;
    setSaving(true);
    try {
      const res = await api.saveOnboarding({ company, policy });
      setDone(true);
      onSaved(res.company, res.policy, res.warnings ?? []);
    } catch {
      /* toast */
    } finally {
      setSaving(false);
    }
  }

  const CUSHIONS = [
    { days: 30, label: "1 mes", hint: "Ajustado: más plata rindiendo" },
    { days: 45, label: "1 mes y medio", hint: "Recomendado" },
    { days: 90, label: "3 meses", hint: "Tranquilo: más plata a mano" },
  ];

  return (
    <ChatCard title={tr("Contame de tu empresa")}>
      <form onSubmit={submit} className={cn("flex flex-col gap-4", done && "pointer-events-none opacity-60")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr("Nombre de la empresa")}>
            <input className={inputCls} required value={company.name} placeholder="Distribuidora del Sur SRL" onChange={(e) => setCompany({ ...company, name: e.target.value })} />
          </Field>
          <Field label={tr("Plata en el banco (fuera de IOL)")} hint={tx`${formatArs(company.declaredCash)} · la sumo a tu saldo de IOL`}>
            <input
              className={inputCls}
              type="number"
              min={0}
              step="any"
              value={company.declaredCash}
              onChange={(e) => setCompany({ ...company, declaredCash: Math.max(0, Math.round(Number(e.target.value))) })}
            />
          </Field>
        </div>
        <div>
          <p className="text-sm font-medium text-ink">{tr("¿Cuánta plata querés tener siempre a mano?")}</p>
          <p className="mb-2 text-xs text-ink-muted">
            {tr("Es tu")} <strong className="text-ink">{tr("colchón")}</strong>{tr(": la plata que queda disponible en el día para gastos e imprevistos, medida en días de gasto de tu empresa. Lo demás se invierte.")}
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {CUSHIONS.map((c) => (
              <button
                key={c.days}
                type="button"
                onClick={() => setPolicy({ ...policy, cushionDays: c.days })}
                className={cn(
                  "rounded-xl border px-3 py-2 text-left transition",
                  policy.cushionDays === c.days ? "border-brand bg-lavender/60 ring-1 ring-brand/30" : "border-line bg-surface hover:border-silver",
                )}
              >
                <span className="block text-sm font-semibold text-ink">{tr(c.label)}</span>
                <span className="block text-[11px] text-ink-muted">{tr(c.hint)}</span>
              </button>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => setAdvanced(!advanced)} className="self-start text-xs font-medium text-ink-muted hover:text-ink">
          {tr(advanced ? "Ocultar opciones avanzadas ▴" : "Opciones avanzadas ▾")}
        </button>
        {advanced && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={tr("Plazo máx. de caución (días)")}>
            <input
              className={inputCls}
              type="number"
              min={1}
              max={120}
              value={policy.maxCaucionDays}
              onChange={(e) => setPolicy({ ...policy, maxCaucionDays: Math.min(120, Math.max(1, Math.round(Number(e.target.value) || 1))) })}
            />
          </Field>
          <Field label={tr("Tope por operación")} hint={formatArs(policy.maxPerOperation)}>
            <input
              className={inputCls}
              type="number"
              min={1}
              step="any"
              value={policy.maxPerOperation}
              onChange={(e) => setPolicy({ ...policy, maxPerOperation: Math.max(1, Math.round(Number(e.target.value))) })}
            />
          </Field>
          <Field label={tr("FCI para el colchón")}>
            <select className={inputCls} value={policy.fciMoneyMarketAsset ?? ""} onChange={(e) => setPolicy({ ...policy, fciMoneyMarketAsset: e.target.value || undefined })}>
              {!market && policy.fciMoneyMarketAsset && <option value={policy.fciMoneyMarketAsset}>{tr(policy.fciMoneyMarketAsset)}</option>}
              {market?.fci
                .filter((f) => f.currency === "ARS")
                .map((f) => (
                  <option key={f.asset} value={f.asset} disabled={!f.operable}>
                    {tr(f.asset)} · {tr(f.description)}
                  </option>
                ))}
            </select>
          </Field>
        </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <Disclaimer kind="advice" />
          <Button type="submit" loading={saving} disabled={done}>
            {tr(done ? "Guardado ✓" : "Siguiente →")}
          </Button>
        </div>
      </form>
    </ChatCard>
  );
}

// ─────────── Datos ───────────

export function CalendarCard({ rows, errors }: { rows: CalendarRow[]; errors: RowError[] }) {
  return (
    <ChatCard title={tx`Calendario de pagos · ${rows.length === 1 ? "1 fila" : tx`${rows.length} filas`}`}>
      {errors.length > 0 && (
        <ul className="mb-3 list-disc rounded-xl bg-red-50 py-2 pr-3 pl-7 text-sm text-red-900">
          {errors.map((e, i) => (
            <li key={i}>
              {tr("Fila")} {e.rowNumber}
              {tr(e.column ? ` (${e.column})` : "")}: {tr(e.message)}
            </li>
          ))}
        </ul>
      )}
      <CalendarByMonth rows={rows} />
    </ChatCard>
  );
}

const MONTH_NAMES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** Filas del calendario separadas por año y mes (pestañas), con el neto de cada mes. */
function CalendarByMonth({ rows }: { rows: CalendarRow[] }) {
  const sorted = [...rows].sort((x, y) => x.fecha.localeCompare(y.fecha));
  const keys = [...new Set(sorted.map((r) => r.fecha.slice(0, 7)))];
  const years = [...new Set(keys.map((k) => k.slice(0, 4)))];
  const [sel, setSel] = useState(keys[0] ?? "");
  const shown = sorted.filter((r) => r.fecha.startsWith(sel));
  const net = shown.reduce((t, r) => t + (r.tipo === "ingreso" ? r.monto : -r.monto), 0);
  if (keys.length === 0) return null;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {years.map((y) => (
          <div key={y} className="flex items-center gap-1">
            <span className="mr-0.5 text-[11px] font-semibold text-ink-muted">{tr(y)}</span>
            {keys
              .filter((k) => k.startsWith(y))
              .map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSel(k)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                    sel === k ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-ink hover:border-silver",
                  )}
                >
                  {tr(MONTH_NAMES[Number(k.slice(5, 7)) - 1])}
                </button>
              ))}
          </div>
        ))}
        <span className={cn("ml-auto text-xs font-semibold tabular-nums", net >= 0 ? "text-emerald-700" : "text-red-700")}>
          {tr("Neto del mes:")} {tr(net >= 0 ? "+" : "−")}
          {formatArsCompact(Math.abs(net))}
        </span>
      </div>
      <table className="w-full text-sm">
        <tbody>
          {shown.map((r) => (
            <tr key={r.rowNumber} className="border-b border-line/60 last:border-0">
              <td className="tabular py-1.5 pr-3 whitespace-nowrap text-ink-muted">{formatDate(r.fecha)}</td>
              <td className="py-1.5 pr-3">{tr(r.concepto)}</td>
              <td className="py-1.5 pr-3">
                <Badge tone="brand">{tr(r.recurrencia === "unica" ? "única" : r.recurrencia)}</Badge>
              </td>
              <td className="py-1.5 text-right">
                <MoneyText amount={r.tipo === "egreso" ? -r.monto : r.monto} signed />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-ink-muted">{tr("Los pagos mensuales y quincenales se repiten en los meses siguientes; acá figuran en su primera fecha.")}</p>
    </div>
  );
}

export function AnalysisCard({ a }: { a: Analysis }) {
  return (
    <ChatCard title={tx`Saldo proyectado a ${a.horizonDays} días, sin invertir nada`}>
      <div className="mb-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Mini label={tr("Saldo inicial")} value={formatArsCompact(a.startingBalance)} />
        <Mini label={tr("Ingresos")} value={formatArsCompact(a.totals.inflows)} tone="text-emerald-700" />
        <Mini label={tr("Egresos")} value={formatArsCompact(a.totals.outflows)} tone="text-red-700" />
        <Mini label={tr("Peor día")} value={`${formatArsCompact(a.minBalance.amount)} · ${formatDateShort(a.minBalance.date)}`} />
      </div>
      <BalanceChart a={a} height={220} />
    </ChatCard>
  );
}

function Mini({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-canvas px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-ink-muted">{tr(label)}</p>
      <p className={cn("tabular font-semibold", tone)}>{tr(value)}</p>
    </div>
  );
}

// ─────────── Plan ───────────

export function SummaryCard({ plan }: { plan: Plan }) {
  return (
    <ChatCard>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="shrink-0 rounded-2xl bg-lavender px-5 py-4 text-center">
          <p className="tabular text-5xl font-semibold leading-none text-brand">{plan.coveredDays}</p>
          <p className="mt-1 text-xs font-medium uppercase tracking-wide text-ink-muted">{tr("días de gastos cubiertos")}</p>
        </div>
        <div className="min-w-0 flex-1">
          <LayersBar plan={plan} />
        </div>
      </div>
      {plan.warnings.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-xs text-amber-800">
          {plan.warnings.map((w) => (
            <li key={w}>⚠ {tr(w)}</li>
          ))}
        </ul>
      )}
    </ChatCard>
  );
}

export function LadderCard({ plan }: { plan: Plan }) {
  return (
    <ChatCard title={tr("Escalera de cauciones")}>
      <LadderGantt ladder={plan.ladder} payments={plan.payments} />
    </ChatCard>
  );
}

export function ProjectionChatCard({ plan }: { plan: Plan }) {
  return <ProjectionCard plan={plan} />;
}

// ─────────── Guardián ───────────

export function GuardianFormCard({
  initial,
  onResult,
}: {
  initial: { amount?: number; date: string; concept?: string };
  onResult: (r: GuardianResult, req: { amount: number; date: string }) => void;
}) {
  const [amount, setAmount] = useState(initial.amount ?? 5_000_000);
  const [date, setDate] = useState(initial.date);
  const [concept, setConcept] = useState(initial.concept ?? "Pago imprevisto");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const r = await api.runGuardian({ amount, date, concept });
      setDone(true);
      onResult(r, { amount, date });
    } catch {
      /* toast */
    } finally {
      setLoading(false);
    }
  }

  return (
    <ChatCard title={tr("Pago imprevisto")}>
      <form onSubmit={submit} className={cn("grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-end", done && "pointer-events-none opacity-60")}>
        <Field label={tr("Monto")} hint={formatArs(amount)}>
          <input className={inputCls} type="number" min={0} step="any" required value={amount} onChange={(e) => setAmount(Math.max(0, Math.round(Number(e.target.value))))} />
        </Field>
        <Field label={tr("Fecha")}>
          <input className={inputCls} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={tr("Concepto")}>
          <input className={inputCls} value={concept} onChange={(e) => setConcept(e.target.value)} />
        </Field>
        <Button type="submit" loading={loading} disabled={amount <= 0 || done} className="sm:mb-[18px]">
          {tr("¿Me alcanza?")}
        </Button>
      </form>
    </ChatCard>
  );
}

/** "¿Y si me pagan tarde?": elegir una cobranza del calendario y cuántos días se atrasa. */
export function LateFormCard({ delayDays, onResult }: { delayDays?: number; onResult: (r: LateCollectionResult) => void }) {
  const [ingresos, setIngresos] = useState<Analysis["events"] | null>(null);
  const [eventId, setEventId] = useState("");
  const [days, setDays] = useState(delayDays ?? 15);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getAnalysis({ silent: true })
      .then((a) => {
        if (!active) return;
        const next = a.events.filter((e) => e.type === "ingreso" && e.businessDate >= a.asOf).slice(0, 12);
        setIngresos(next);
        // La de mayor monto entre las próximas: es la que más duele si se atrasa.
        const biggest = next.slice(0, 6).reduce<(typeof next)[number] | undefined>((m, e) => (!m || e.amount > m.amount ? e : m), undefined);
        setEventId(biggest?.id ?? "");
      })
      .catch(() => active && setIngresos([]));
    return () => {
      active = false;
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const r = await api.runLateCollection({ eventId: eventId || undefined, delayDays: days });
      setDone(true);
      onResult(r);
    } catch {
      /* toast */
    } finally {
      setLoading(false);
    }
  }

  return (
    <ChatCard title={tr("¿Y si me pagan tarde?")}>
      {ingresos && ingresos.length === 0 ? (
        <p className="text-sm text-ink-muted">{tr("No hay cobranzas futuras en tu calendario.")}</p>
      ) : (
        <form onSubmit={submit} className={cn("grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end", done && "pointer-events-none opacity-60")}>
          <Field label={tr("Cobranza")}>
            <select className={inputCls} value={eventId} onChange={(e) => setEventId(e.target.value)} disabled={!ingresos}>
              {(ingresos ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {formatDateShort(e.businessDate)} · {tr(e.concept)} · {formatArsCompact(e.amount)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={tr("Días de atraso")}>
            <input className={inputCls} type="number" min={1} max={90} required value={days} onChange={(e) => setDays(Math.min(90, Math.max(1, Math.round(Number(e.target.value)))))} />
          </Field>
          <Button type="submit" loading={loading} disabled={!ingresos || done} className="sm:mb-[18px]">
            {tr("¿Aguanto?")}
          </Button>
        </form>
      )}
    </ChatCard>
  );
}

const SOURCE_LABEL: Record<GuardianAction["source"], string> = {
  efectivo_t0: "Efectivo disponible (T0)",
  fci_rescate: "Rescate del FCI money market",
  excedente_libre: "Excedente libre",
};

export function GuardianCard({ result, plan, onPrepare }: { result: GuardianResult; plan: Plan | null; onPrepare: (operationId: string) => void }) {
  const untouched = result.untouchedCauciones.map((id) => plan?.suggestions.find((s) => s.id === id)).filter((s) => s !== undefined);
  return (
    <ChatCard className={cn("border-2", result.covered ? "border-emerald-300" : "border-red-300")}>
      <div className="flex items-center gap-3">
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white", result.covered ? "bg-emerald-500" : "bg-red-500")}>
          {tr(result.covered ? "✓" : "!")}
        </span>
        <div>
          <p className="font-semibold">{tr(result.covered ? "Cubierto" : result.shortfall <= 0 ? "No llega a tiempo" : tx`Faltan ${formatArs(result.shortfall)}`)}</p>
          <p className="text-xs text-ink-muted">
            {tr("Nuevo saldo mínimo")} {formatArs(result.newMinBalance.amount)} {tr("el")} {formatDate(result.newMinBalance.date)}
          </p>
        </div>
      </div>
      <ol className="mt-3 flex flex-col gap-2">
        {result.actions.map((a) => (
          <li key={a.order} className="flex flex-wrap items-center gap-3 rounded-xl bg-canvas p-3 text-sm">
            <span className="flex size-6 items-center justify-center rounded-full bg-surface text-xs font-bold text-brand">{a.order}</span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{tr(SOURCE_LABEL[a.source])}</p>
              <p className="text-xs text-ink-muted">
                {formatArs(a.amount)} {tr("· llega el")} {formatDateShort(a.availableOn)} {tr("· costo estimado")} {formatArs(a.cost)}
              </p>
            </div>
            <Badge tone={a.arrivesInTime ? "success" : "danger"} dot>
              {tr(a.arrivesInTime ? "Llega a tiempo" : "No llega")}
            </Badge>
            {a.operationId && (
              <Button size="sm" onClick={() => onPrepare(a.operationId!)}>
                {tr("Preparar rescate")}
              </Button>
            )}
          </li>
        ))}
      </ol>
      {untouched.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-medium text-ink-muted">{tr("Cauciones que no se tocan")}</p>
          <div className="flex flex-wrap gap-1.5">
            {untouched.map((s) => (
              <Badge key={s.id} tone="brand">
                🔒 {formatArsCompact(s.amount)} {tr("· vence")} {tr(s.endDate ? formatDateShort(s.endDate) : "—")}
                {tr(s.tna !== null ? ` · ${formatTna(s.tna)}` : "")}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </ChatCard>
  );
}

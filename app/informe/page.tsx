"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { INSTRUMENT_LABEL, LAYERS } from "@/components/app/PlanWidgets";
import { api } from "@/lib/api-client";
import type { IolStatus, Onboarding, Plan } from "@/lib/contracts";
import { trackEvent } from "@/lib/events";
import { formatArs, formatDate, formatDateShort, formatTna, formatPct } from "@/lib/format";
import { tr, tx } from "@/lib/i18n";

interface Data {
  plan: Plan | null;
  onboarding: Onboarding | null;
  iol: IolStatus | null;
}

/**
 * Informe del plan para imprimir o guardar como PDF (diálogo de impresión del navegador).
 * Con ?print=1 abre el diálogo solo, apenas carga.
 */
export default function InformePage() {
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getPlan({ silent: true }).catch(() => null),
      api.getOnboarding({ silent: true }).catch(() => null),
      api.getIolStatus({ silent: true }).catch(() => null),
    ]).then(([plan, onboarding, iol]) => active && setData({ plan, onboarding, iol }));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!data?.plan || new URLSearchParams(window.location.search).get("print") !== "1") return;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [data]);

  if (!data) return <p className="p-10 text-sm text-ink-muted">{tr("Armando el informe…")}</p>;
  const { plan, onboarding, iol } = data;
  if (!plan) {
    return (
      <div className="mx-auto max-w-xl p-10 text-sm">
        <p className="mb-4">{tr("Todavía no hay un plan para exportar.")}</p>
        <Link href="/" className="font-semibold text-brand underline">
          {tr("Volver al tesorero")}
        </Link>
      </div>
    );
  }

  const total = LAYERS.reduce((s, l) => s + plan.layers[l.id], 0);
  const paymentById = new Map(plan.payments.map((p) => [p.id, p]));
  const interest = plan.suggestions.reduce((a, s) => a + s.estimatedInterest, 0);

  return (
    <div className="informe min-h-screen bg-canvas print:bg-white">
      <style>{tr(`@page { size: A4; margin: 14mm; } @media print { html, body { background: white !important; } .informe section { break-inside: avoid; } } .informe td.n, .informe th.n { white-space: nowrap; }`)}</style>

      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white/90 px-6 py-3 backdrop-blur print:hidden">
        <Link href="/" className="text-sm font-medium text-ink-muted hover:text-ink">
          {tr("← Volver")}
        </Link>
        <button
          type="button"
          onClick={() => {
            trackEvent("pdf");
            window.print();
          }}
          className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand/90"
        >
          {tr("Descargar PDF")}
        </button>
      </div>

      <article className="mx-auto my-8 flex max-w-[210mm] flex-col gap-7 bg-white p-10 text-[13px] leading-relaxed text-ink shadow-sm print:my-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-brand pb-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-ink-muted">{tr("TesorerIA · Plan de tesorería")}</p>
            <h1 className="mt-1 text-2xl font-bold">{tr(onboarding?.company.name ?? "Mi empresa")}</h1>
            {onboarding?.company.sector && <p className="text-ink-muted">{tr(onboarding.company.sector)}</p>}
          </div>
          <div className="text-right text-xs text-ink-muted">
            <p>{tr("Al")} {formatDate(plan.asOf)}</p>
            <p>Plan {tr(plan.id)}</p>
            {iol?.mock && <p className="mt-1 font-semibold text-amber-700">{tr("Demo simulada: datos ficticios")}</p>}
          </div>
        </header>

        <section className="grid grid-cols-4 gap-3">
          <Kpi label={tr("Días de gastos cubiertos")} value={String(plan.coveredDays)} strong />
          <Kpi label={tr("Caja total")} value={formatArs(total)} />
          <Kpi label={tr("Interés estimado del plan")} value={formatArs(interest)} />
          <Kpi label={tr("Colchón de la política")} value={onboarding ? tx`${onboarding.policy.cushionDays} días` : "—"} />
        </section>

        <section>
          <H2>{tr("Las tres capas")}</H2>
          <div className="flex h-6 w-full overflow-hidden rounded-md" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
            {LAYERS.map((l) => (
              <div key={l.id} className={l.color} style={{ width: `${total ? (plan.layers[l.id] / total) * 100 : 0}%` }} />
            ))}
          </div>
          <table className="mt-3 w-full">
            <tbody>
              {LAYERS.map((l) => (
                <tr key={l.id} className="border-b border-line/70">
                  <td className="py-1.5 font-medium">{tr(l.label)}</td>
                  <td className="py-1.5 text-ink-muted">{tr(l.hint)}</td>
                  <td className="n py-1.5 pl-3 text-right tabular-nums">{formatArs(plan.layers[l.id])}</td>
                  <td className="n w-14 py-1.5 pl-3 text-right tabular-nums text-ink-muted">{formatPct(total ? Math.round((plan.layers[l.id] / total) * 100) : 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <H2>{tr("Qué se hace con la plata")}</H2>
          <table className="w-full">
            <thead>
              <tr className="border-b border-ink/20 text-left text-xs text-ink-muted">
                <th className="py-1.5 font-medium">{tr("Instrumento")}</th>
                <th className="n py-1.5 pl-3 text-right font-medium">{tr("Monto")}</th>
                <th className="n py-1.5 pl-3 font-medium">{tr("Desde")}</th>
                <th className="n py-1.5 pl-3 font-medium">{tr("Vence")}</th>
                <th className="n py-1.5 pl-3 text-right font-medium">{tr("TNA")}</th>
                <th className="n py-1.5 pl-3 text-right font-medium">{tr("Interés est.")}</th>
              </tr>
            </thead>
            <tbody>
              {plan.suggestions.map((s) => (
                <tr key={s.id} className="border-b border-line/70 align-top">
                  <td className="py-1.5">
                    <p className="font-medium">{tr(INSTRUMENT_LABEL[s.instrument])}</p>
                    <p className="text-xs text-ink-muted">{tr(s.reasonText)}</p>
                  </td>
                  <td className="n py-1.5 pl-3 text-right tabular-nums">{formatArs(s.amount)}</td>
                  <td className="n py-1.5 pl-3 tabular-nums">{formatDateShort(s.startDate)}</td>
                  <td className="n py-1.5 pl-3 tabular-nums">{tr(s.endDate ? formatDateShort(s.endDate) : "—")}</td>
                  <td className="n py-1.5 pl-3 text-right tabular-nums">{tr(s.tna !== null ? formatTna(s.tna) : "—")}</td>
                  <td className="n py-1.5 pl-3 text-right tabular-nums">{formatArs(s.estimatedInterest)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {plan.ladder.length > 0 && (
          <section>
            <H2>{tr("Escalera de cauciones")}</H2>
            <p className="mb-2 text-ink-muted">{tr("Cada caución vence al menos un día hábil antes del pago que cubre. Ninguna se rompe para un imprevisto.")}</p>
            <table className="w-full">
              <tbody>
                {plan.ladder.map((c) => (
                  <tr key={c.id} className="border-b border-line/70 align-top">
                    <td className="n py-1.5 pl-3 tabular-nums">{formatArs(c.amount)}</td>
                    <td className="n py-1.5 pl-3 tabular-nums">
                      {tr("vence")} {tr(c.endDate ? formatDateShort(c.endDate) : "—")} · {c.days} {tr("días")}
                    </td>
                    <td className="py-1.5 text-ink-muted">
                      {tr(c.covers
                        .map((id) => paymentById.get(id))
                        .filter((p) => p !== undefined)
                        .map((p) => `${tr(p.concept)} (${formatDateShort(p.businessDate)})`)
                        .join(", ") || "Excedente")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section>
          <H2>{tr("Próximos pagos")}</H2>
          <table className="w-full">
            <tbody>
              {plan.payments.slice(0, 12).map((p) => (
                <tr key={p.id} className="border-b border-line/70">
                  <td className="n w-24 py-1.5 tabular-nums">{formatDateShort(p.businessDate)}</td>
                  <td className="py-1.5">{tr(p.concept)}</td>
                  <td className="n py-1.5 pl-3 text-right tabular-nums">{formatArs(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <H2>{tr("Proyección del rendimiento")}</H2>
          <table className="w-full">
            <thead>
              <tr className="border-b border-ink/20 text-left text-xs text-ink-muted">
                <th className="py-1.5 font-medium">{tr("Plazo")}</th>
                <th className="n py-1.5 pl-3 text-right font-medium">{tr("Pesimista")}</th>
                <th className="n py-1.5 pl-3 text-right font-medium">Base</th>
                <th className="n py-1.5 pl-3 text-right font-medium">{tr("Optimista")}</th>
              </tr>
            </thead>
            <tbody>
              {plan.projection.map((p) => (
                <tr key={p.months} className="border-b border-line/70">
                  <td className="py-1.5">{p.months} {tr("meses")}</td>
                  <td className="n py-1.5 pl-3 text-right tabular-nums">{formatArs(p.pessimistic)}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{formatArs(p.base)}</td>
                  <td className="n py-1.5 pl-3 text-right tabular-nums">{formatArs(p.optimistic)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1.5 text-xs text-ink-muted">{tr("Rango de intereses estimados:")} {tr(plan.projectionDisclaimer)}.</p>
        </section>

        {plan.warnings.length > 0 && (
          <section>
            <H2>{tr("A tener en cuenta")}</H2>
            <ul className="list-disc pl-5">
              {plan.warnings.map((w) => (
                <li key={w}>{tr(w)}</li>
              ))}
            </ul>
          </section>
        )}

        <footer className="border-t border-line pt-3 text-xs text-ink-muted">
          {tr("Generado por TesorerIA. La IA propone y explica, el código calcula y el dueño aprueba: ninguna operación se ejecuta sin confirmación en IOL.")} <strong>{tr("No es asesoramiento financiero.")}</strong> {tr("Las proyecciones son una estimación, no una garantía.")}
        </footer>
      </article>
    </div>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-brand-deep">{children}</h2>;
}

function Kpi({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <p className="text-[11px] text-ink-muted">{tr(label)}</p>
      <p className={strong ? "text-2xl font-bold text-brand" : "text-base font-semibold tabular-nums"}>{tr(value)}</p>
    </div>
  );
}

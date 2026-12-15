"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Card, CardHeader, LinkButton, MoneyText, SkeletonText } from "@/components/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import { cn } from "@/lib/cn";
import type { BondsResponse } from "@/lib/contracts";
import { formatDate, formatTna } from "@/lib/format";
import { tr, tx } from "@/lib/i18n";

/** F-13 · Alternativas con LECAP/BONCAP a las cauciones del plan. Solo simulación: la app no compra bonos. */
export function BondsSection({ planId }: { planId: string }) {
  // El resultado queda asociado al plan que lo pidió: con un plan nuevo se muestra "cargando" sin resetear a mano.
  const [state, setState] = useState<{ planId: string; data?: BondsResponse; error?: string } | null>(null);
  const current = state?.planId === planId ? state : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    let active = true;
    api
      .getBonds({ silent: true })
      .then((r) => active && setState({ planId, data: r }))
      .catch((e: unknown) => active && setState({ planId, error: errorMessage(e) }));
    return () => {
      active = false;
    };
  }, [planId]);

  return (
    <Card>
      <CardHeader
        title={tr("Alternativas con letras (LECAP / BONCAP)")}
        subtitle={data ? tx`${data.curveLabel} · curva al ${formatDate(data.asOf.slice(0, 10))}` : "Comparadas con la caución al mismo plazo"}
        action={<Badge tone="info">{tr("Solo simulación")}</Badge>}
      />
      {error && <Alert tone="warning">{tr(error)}</Alert>}
      {!error && !data && <SkeletonText lines={4} />}
      {data && (
        <div className={cn("flex flex-col gap-3", !data.allowedByPolicy && "opacity-60")}>
          {!data.allowedByPolicy && (
            <Alert tone="info" action={<LinkButton href="/onboarding" size="sm" variant="secondary">{tr("Ir a la política")}</LinkButton>}>
              {tr("Habilitá bonos en la política para considerarlos.")}
            </Alert>
          )}
          {data.alternatives.length === 0 && <p className="text-sm text-ink-muted">{tr("No encontramos letras que venzan a tiempo para los pagos.")}</p>}
          {data.alternatives.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pr-3 font-medium">{tr("Letra")}</th>
                    <th className="py-2 pr-3 font-medium">{tr("Vence")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{tr("TIR")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{tr("Monto")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{tr("Ganancia")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{tr("vs. caución")}</th>
                    <th className="py-2 font-medium">{tr("Por qué")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.alternatives.map((a, i) => (
                    <tr key={`${a.suggestionId}-${a.bond.ticker}-${i}`} className="border-b border-line/60 align-top">
                      <td className="py-2 pr-3 font-semibold">{tr(a.bond.ticker)}</td>
                      <td className="tabular py-2 pr-3 whitespace-nowrap">
                        {formatDate(a.bond.maturityDate)}
                        <span className="block text-xs text-ink-muted">{tr("antes del")} {formatDate(a.deadline)}</span>
                      </td>
                      <td className="tabular py-2 pr-3 text-right">{formatTna(a.bond.tir)}</td>
                      <td className="py-2 pr-3 text-right">
                        <MoneyText amount={a.amount} compact />
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <MoneyText amount={a.simulation.gain} />
                      </td>
                      <td className={cn("py-2 pr-3 text-right font-semibold", a.extraGain > 0 ? "text-emerald-700" : "text-ink-muted")}>
                        <MoneyText amount={a.extraGain} signed={a.extraGain > 0} />
                      </td>
                      <td className="max-w-md py-2 text-xs text-ink-muted">{tr(a.reasonText)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-ink-muted">
            {tr(data.note)} {tr("Ganancias:")} {tr(data.disclaimer)}{tr(". No es asesoramiento financiero.")}
          </p>
        </div>
      )}
    </Card>
  );
}

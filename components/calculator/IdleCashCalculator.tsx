"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { ArsInput, Button, Card, Disclaimer } from "@/components/ui";
import type { ReferenceRates } from "@/lib/contracts";
import { fromHash, IDLE_CASH_DEFAULTS, idleCash, MAX_AMOUNT, MAX_DAYS_AT_HAND, toHash, type IdleCashInput } from "@/lib/engine/idle-cash";
import { trackEvent } from "@/lib/events";
import { formatArs, formatDate, formatTna, formatNumber } from "@/lib/format";
import { tr, tx } from "@/lib/i18n";

/** Si ArgentinaDatos no responde, se usa esta TNA y la página avisa que es un ejemplo. */
const EXAMPLE_TNA = 0.2;

const onHashChange = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

/** `onUse`: sigue en el chat con el saldo que cargó el visitante. */
export function IdleCashCalculator({ rates, onUse }: { rates: ReferenceRates | null; onUse: (balance: number) => void }) {
  // Un link compartido trae los montos en el hash; lo que edita el visitante tiene prioridad.
  const hash = useSyncExternalStore(onHashChange, () => window.location.hash, () => "");
  const [edits, setEdits] = useState<Partial<IdleCashInput>>({});
  const [shared, setShared] = useState<"copied" | "failed" | null>(null);
  const tracked = useRef(false);

  const input: IdleCashInput = { ...IDLE_CASH_DEFAULTS, ...fromHash(hash), ...edits };
  const tna = rates?.fciMmTna ?? EXAMPLE_TNA;
  const r = idleCash(input, tna);

  const edit = (patch: Partial<IdleCashInput>) => {
    if (!tracked.current) {
      tracked.current = true;
      trackEvent("calculadora");
    }
    setShared(null);
    setEdits((e) => ({ ...e, ...patch }));
  };

  async function share() {
    const url = `${window.location.origin}/calculadora${toHash(input)}`;
    const text = tx`Una caja parada de ${formatArs(r.idle)} deja de ganar unos ${formatArs(r.perMonth)} por mes. Calculá la tuya:`;
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      // Si cierra el menú de compartir, no hay nada que avisar.
      await navigator.share({ title: "¿Cuánto pierde tu caja parada?", text, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setShared("copied");
    } catch {
      setShared("failed");
    }
  }

  return (
    <>
      <Card padding="none" className="grid overflow-hidden shadow-lg @3xl:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <h2 className="text-lg font-semibold">{tr("Tu empresa")}</h2>
          <MoneyInput label={tr("Saldo promedio en la cuenta")} value={input.balance} onChange={(balance) => edit({ balance })} />
          <MoneyInput label={tr("Gasto mensual")} hint={tr("Sueldos, proveedores, impuestos, alquiler…")} value={input.monthlySpend} onChange={(monthlySpend) => edit({ monthlySpend })} />
          <label className="flex flex-col gap-2">
            <span className="flex items-baseline justify-between gap-3 text-sm font-medium">
              {tr("Días de gastos que querés dejar en la cuenta")}
              <span className="tabular shrink-0 text-base font-semibold">{tr(input.daysAtHand === 1 ? "1 día" : tx`${input.daysAtHand} días`)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={MAX_DAYS_AT_HAND}
              value={input.daysAtHand}
              onChange={(e) => edit({ daysAtHand: Number(e.target.value) })}
              className="h-6 w-full accent-brand"
            />
            <span className="text-xs text-ink-muted">{tr("Dejás")} {formatArs(r.kept)} {tr("a mano. Esa parte no entra en el cálculo.")}</span>
          </label>
        </div>

        <div className="flex flex-col justify-between gap-6 bg-brand-deep p-6 text-white sm:p-8">
          {r.idle > 0 ? (
            <>
              <div aria-live="polite">
                <p className="text-sm text-white/70">{tr("Por mes dejás de ganar unos")}</p>
                <p className="tabular mt-1 text-3xl font-semibold tracking-tight whitespace-nowrap @3xl:text-4xl">{formatArs(r.perMonth)}</p>
                <p className="mt-3 text-sm text-white/70">
                  {tr("sobre")} <strong className="font-semibold text-white">{formatArs(r.idle)}</strong> {tr("que hoy están quietos.")}
                </p>
              </div>
              <dl className="flex flex-wrap gap-x-10 gap-y-4 border-y border-white/15 py-5">
                <div>
                  <dt className="text-xs text-white/60">{tr("Por día")}</dt>
                  <dd className="tabular mt-1 text-lg font-semibold whitespace-nowrap sm:text-xl">{formatArs(r.perDay)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-white/60">{tr("Por año")}</dt>
                  <dd className="tabular mt-1 text-lg font-semibold whitespace-nowrap sm:text-xl">{formatArs(r.perYear)}</dd>
                </div>
              </dl>
              {r.spendDays !== null && r.spendDays > 0 && (
                <p className="text-sm text-white/80">
                  {tr("En un año, eso equivale a")} <strong className="font-semibold text-white">{tr(r.spendDays === 1 ? "1 día" : tx`${formatNumber(r.spendDays)} días`)}</strong> {tr("de tus gastos.")}
                </p>
              )}
            </>
          ) : (
            <div aria-live="polite">
              <p className="text-2xl font-semibold text-balance">{tr("Con esos números no tenés caja parada")}</p>
              <p className="mt-2 text-sm text-white/70">{tr("Todo tu saldo queda a mano para los gastos. Probá con menos días o con otro saldo.")}</p>
            </div>
          )}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="inverse"
                size="lg"
                className="sm:flex-1"
                onClick={() => {
                  trackEvent("calculadora_plan");
                  onUse(input.balance);
                }}
              >
                {tr("Probar con el tesorero")}
              </Button>
              <Button variant="inverseGhost" size="lg" className="border border-white/25" onClick={() => void share()}>
                {tr(shared === "copied" ? "Link copiado" : "Compartir")}
              </Button>
            </div>
            <p role="status" className="text-xs text-white/60">
              {tr(shared === "failed" ? "No pude copiar el link. Probá desde otro navegador." : "El link para compartir incluye los montos que cargaste.")}
            </p>
          </div>
        </div>
      </Card>

      <section className="mt-6 flex flex-col gap-2 px-1 text-sm text-ink-muted">
        <h2 className="font-semibold text-ink">{tr("Cómo se calcula")}</h2>
        {rates ? (
          <p>
            {tr("Usamos una TNA de")} <strong className="text-ink">{formatTna(tna)}</strong>{tr(": la mediana de")} {rates.funds} {tr("fondos money market grandes en pesos al")} {formatDate(rates.asOf)}{tr(". Fuente:")}{" "}
            <a href="https://argentinadatos.com" target="_blank" rel="noopener noreferrer" className="text-brand underline">
              ArgentinaDatos
            </a>
            .
          </p>
        ) : (
          <p>
            {tr("No pudimos consultar las tasas de hoy, así que usamos una")} <strong className="text-ink">{tr("TNA de ejemplo de")} {formatTna(tna)}</strong>.
          </p>
        )}
        <p>{tr("Es interés simple: no suma la reinversión ni descuenta impuestos. La tasa cambia todos los días. El mes es de 30 días y el año, de 365.")}</p>
        <p>{tr("Los montos se calculan en tu navegador y no los guardamos. Si seguís con \"Probar con el tesorero\", le pasamos el saldo al tesorero.")}</p>
        <Disclaimer />
      </section>
    </>
  );
}


/** Monto en pesos con puntos de miles mientras se escribe, sin que el cursor salte al final. */
function MoneyInput({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{tr(label)}</span>
      <span className="flex h-12 items-center gap-2 rounded-xl border border-line bg-surface px-4 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
        <span aria-hidden className="text-ink-muted">
          $
        </span>
        <ArsInput
          value={value}
          max={MAX_AMOUNT}
          onChange={onChange}
          className="tabular w-full min-w-0 bg-transparent text-lg font-semibold outline-none"
        />
      </span>
      {hint && <span className="text-xs text-ink-muted">{tr(hint)}</span>}
    </label>
  );
}

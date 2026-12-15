"use client";

import { useRef, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { Button, Card, Disclaimer, LinkButton } from "@/components/ui";
import type { ReferenceRates } from "@/lib/contracts";
import { fromHash, IDLE_CASH_DEFAULTS, idleCash, MAX_AMOUNT, MAX_DAYS_AT_HAND, toHash, type IdleCashInput } from "@/lib/engine/idle-cash";
import { trackEvent } from "@/lib/events";
import { formatArs, formatDate, formatTna } from "@/lib/format";
import { saveCashForChat } from "@/lib/handoff";

/** Si ArgentinaDatos no responde, se usa esta TNA y la página avisa que es un ejemplo. */
const EXAMPLE_TNA = 0.2;

const onHashChange = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

export function IdleCashCalculator({ rates }: { rates: ReferenceRates | null }) {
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
    const text = `Una caja parada de ${formatArs(r.idle)} deja de ganar unos ${formatArs(r.perMonth)} por mes. Calculá la tuya:`;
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
      <Card padding="none" className="grid overflow-hidden shadow-lg lg:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <h2 className="text-lg font-semibold">Tu empresa</h2>
          <MoneyInput label="Saldo promedio en la cuenta" value={input.balance} onChange={(balance) => edit({ balance })} />
          <MoneyInput label="Gasto mensual" hint="Sueldos, proveedores, impuestos, alquiler…" value={input.monthlySpend} onChange={(monthlySpend) => edit({ monthlySpend })} />
          <label className="flex flex-col gap-2">
            <span className="flex items-baseline justify-between gap-3 text-sm font-medium">
              Días de gastos que querés dejar en la cuenta
              <span className="tabular shrink-0 text-base font-semibold">{input.daysAtHand === 1 ? "1 día" : `${input.daysAtHand} días`}</span>
            </span>
            <input
              type="range"
              min={0}
              max={MAX_DAYS_AT_HAND}
              value={input.daysAtHand}
              onChange={(e) => edit({ daysAtHand: Number(e.target.value) })}
              className="h-6 w-full accent-brand"
            />
            <span className="text-xs text-ink-muted">Dejás {formatArs(r.kept)} a mano. Esa parte no entra en el cálculo.</span>
          </label>
        </div>

        <div className="flex flex-col justify-between gap-6 bg-brand-deep p-6 text-white sm:p-8">
          {r.idle > 0 ? (
            <>
              <div aria-live="polite">
                <p className="text-sm text-white/70">Por mes dejás de ganar unos</p>
                <p className="tabular mt-1 text-3xl font-semibold tracking-tight whitespace-nowrap sm:text-5xl">{formatArs(r.perMonth)}</p>
                <p className="mt-3 text-sm text-white/70">
                  sobre <strong className="font-semibold text-white">{formatArs(r.idle)}</strong> que hoy están quietos.
                </p>
              </div>
              <dl className="flex flex-wrap gap-x-10 gap-y-4 border-y border-white/15 py-5">
                <div>
                  <dt className="text-xs text-white/60">Por día</dt>
                  <dd className="tabular mt-1 text-lg font-semibold whitespace-nowrap sm:text-xl">{formatArs(r.perDay)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-white/60">Por año</dt>
                  <dd className="tabular mt-1 text-lg font-semibold whitespace-nowrap sm:text-xl">{formatArs(r.perYear)}</dd>
                </div>
              </dl>
              {r.spendDays !== null && r.spendDays > 0 && (
                <p className="text-sm text-white/80">
                  En un año, eso equivale a <strong className="font-semibold text-white">{r.spendDays === 1 ? "1 día" : `${r.spendDays.toLocaleString("es-AR")} días`}</strong> de tus gastos.
                </p>
              )}
            </>
          ) : (
            <div aria-live="polite">
              <p className="text-2xl font-semibold text-balance">Con esos números no tenés caja parada</p>
              <p className="mt-2 text-sm text-white/70">Todo tu saldo queda a mano para los gastos. Probá con menos días o con otro saldo.</p>
            </div>
          )}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <LinkButton
                href="/"
                variant="inverse"
                size="lg"
                className="sm:flex-1"
                onClick={() => {
                  saveCashForChat(input.balance);
                  trackEvent("calculadora_plan");
                }}
              >
                Armá tu plan gratis
              </LinkButton>
              <Button variant="inverseGhost" size="lg" className="border border-white/25" onClick={() => void share()}>
                {shared === "copied" ? "Link copiado" : "Compartir"}
              </Button>
            </div>
            <p role="status" className="text-xs text-white/60">
              {shared === "failed" ? "No pude copiar el link. Probá desde otro navegador." : "El link para compartir incluye los montos que cargaste."}
            </p>
          </div>
        </div>
      </Card>

      <section className="mt-6 flex flex-col gap-2 px-1 text-sm text-ink-muted">
        <h2 className="font-semibold text-ink">Cómo se calcula</h2>
        {rates ? (
          <p>
            Usamos una TNA de <strong className="text-ink">{formatTna(tna)}</strong>: la mediana de {rates.funds} fondos money market grandes en pesos al {formatDate(rates.asOf)}. Fuente:{" "}
            <a href="https://argentinadatos.com" target="_blank" rel="noopener noreferrer" className="text-brand underline">
              ArgentinaDatos
            </a>
            .
          </p>
        ) : (
          <p>
            No pudimos consultar las tasas de hoy, así que usamos una <strong className="text-ink">TNA de ejemplo de {formatTna(tna)}</strong>.
          </p>
        )}
        <p>Es interés simple: no suma la reinversión ni descuenta impuestos. La tasa cambia todos los días. El mes es de 30 días y el año, de 365.</p>
        <p>Los montos se calculan en tu navegador y no los guardamos. Si seguís con &quot;Armá tu plan&quot;, le pasamos el saldo al tesorero.</p>
        <Disclaimer />
      </section>
    </>
  );
}

const digitsOf = (s: string) => s.replace(/\D/g, "");

/** Monto en pesos con puntos de miles mientras se escribe, sin que el cursor salte al final. */
function MoneyInput({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange: (v: number) => void }) {
  function handle(e: ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    const digitsAfterCaret = digitsOf(el.value.slice(el.selectionStart ?? el.value.length)).length;
    onChange(Math.min(Number(digitsOf(el.value).slice(0, 15)), MAX_AMOUNT));
    requestAnimationFrame(() => {
      let pos = el.value.length;
      for (let left = digitsAfterCaret; left > 0 && pos > 0; pos--) if (/\d/.test(el.value[pos - 1])) left--;
      el.setSelectionRange(pos, pos);
    });
  }
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-4 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
        <span aria-hidden className="text-ink-muted">
          $
        </span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value ? value.toLocaleString("es-AR") : ""}
          placeholder="0"
          onChange={handle}
          className="tabular w-full min-w-0 bg-transparent text-lg font-semibold outline-none"
        />
      </span>
      {hint && <span className="text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

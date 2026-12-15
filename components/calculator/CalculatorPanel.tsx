"use client";

import { useEffect, useRef, useState } from "react";
import { Card, Skeleton } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { ReferenceRates } from "@/lib/contracts";
import { tr } from "@/lib/i18n";
import { IdleCashCalculator } from "./IdleCashCalculator";

/** La calculadora dentro de la pantalla del tesorero. Pide las tasas recién cuando se abre por primera vez. */
export function CalculatorPanel({ active, onUse }: { active: boolean; onUse: (balance: number) => void }) {
  // undefined = todavía no se pidieron; null = no hay tasas de hoy (se usa una de ejemplo y se avisa).
  const [rates, setRates] = useState<ReferenceRates | null | undefined>(undefined);
  const asked = useRef(false);

  useEffect(() => {
    if (!active || asked.current) return;
    asked.current = true;
    api
      .getMarket({ silent: true })
      .then((m) => setRates(m.reference ?? null))
      .catch(() => setRates(null));
  }, [active]);

  return (
    <div className="@container h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{tr("¿Cuánto pierde tu caja parada?")}</h1>
        <p className="mt-1.5 mb-5 max-w-xl text-sm text-ink-muted">{tr("La plata quieta en la cuenta corriente no rinde nada. Poné tus números y mirá cuánto dejás de ganar.")}</p>
        {rates === undefined ? (
          <Card padding="lg" className="flex flex-col gap-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-72 w-full" />
          </Card>
        ) : (
          <IdleCashCalculator rates={rates} onUse={onUse} />
        )}
      </div>
    </div>
  );
}

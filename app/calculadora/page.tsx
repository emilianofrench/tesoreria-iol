import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { IdleCashCalculator } from "@/components/calculator/IdleCashCalculator";
import { Brand } from "@/components/layout/Brand";
import { Card, Skeleton } from "@/components/ui";
import { referenceRates } from "@/lib/iol/reference-rates";

const TITLE = "¿Cuánto pierde tu caja parada? · TesorerIA";
const DESCRIPTION = "Calculá en segundos cuánto deja de ganar tu empresa por tener la plata quieta en la cuenta, con tasas reales de FCI money market.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/calculadora" },
  openGraph: { type: "website", locale: "es_AR", url: "/calculadora", siteName: "TesorerIA", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/** Calculadora pública: no pide login ni guarda los montos. */
export default function CalculadoraPage() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-gradient-to-b from-brand-deep to-[#1a1b1f] pt-5 pb-28 text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-8">
          <Brand />
          <h1 className="mt-10 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">¿Cuánto pierde tu caja parada?</h1>
          <p className="mt-3 max-w-xl text-base text-white/70">
            La plata quieta en la cuenta corriente no rinde nada. Poné tus números y mirá cuánto dejás de ganar.
          </p>
        </div>
      </header>
      <main className="mx-auto -mt-20 max-w-5xl px-4 pb-12 sm:px-8">
        <Suspense fallback={<CalculatorSkeleton />}>
          <WithRates />
        </Suspense>
      </main>
    </div>
  );
}

async function WithRates() {
  await connection();
  return <IdleCashCalculator rates={await referenceRates()} />;
}

function CalculatorSkeleton() {
  return (
    <Card padding="lg" className="flex flex-col gap-4">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-72 w-full" />
    </Card>
  );
}

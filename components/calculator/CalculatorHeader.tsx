"use client";

import { Brand } from "@/components/layout/Brand";
import { DisplayControls } from "@/components/layout/Theme";
import { tr } from "@/lib/i18n";

export function CalculatorHeader() {
  return (
    <header className="bg-gradient-to-b from-brand-deep to-[#1a1b1f] pt-5 pb-28 text-white">
      <div className="mx-auto max-w-5xl px-4 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <Brand compact />
          <DisplayControls />
        </div>
        <h1 className="mt-10 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">{tr("¿Cuánto pierde tu caja parada?")}</h1>
        <p className="mt-3 max-w-xl text-base text-white/70">{tr("La plata quieta en la cuenta corriente no rinde nada. Poné tus números y mirá cuánto dejás de ganar.")}</p>
      </div>
    </header>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { AppNav, AppNavFallback } from "./AppNav";
import { IolStatusPill } from "./IolStatusPill";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-30">
      <div className="bg-brand-deep text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="flex size-8 items-center justify-center rounded-lg bg-brand text-sm font-bold"
            >
              T
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-semibold">Tesorero IOL</span>
              <span className="block text-[11px] text-white/60">Tesorería con IA para PyMEs</span>
            </span>
          </Link>
          <IolStatusPill />
        </div>
      </div>
      <div className="border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-2 sm:px-6">
          <Suspense fallback={<AppNavFallback />}>
            <AppNav />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

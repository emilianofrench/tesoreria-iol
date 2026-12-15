"use client";

import Link from "next/link";
import { tr } from "@/lib/i18n";

export function AppFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>
          {tr("Esto no es asesoramiento financiero. Las proyecciones son estimaciones, no garantías.")}
        </p>
        <Link href="/audit" className="shrink-0 font-medium text-brand hover:underline">
          {tr("Ver registro de auditoría")}
        </Link>
      </div>
    </footer>
  );
}

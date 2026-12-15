import type { ReactNode } from "react";
import { tr } from "@/lib/i18n";

/** Título de página con subtítulo y acciones a la derecha. */
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{tr(title)}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-muted">{tr(subtitle)}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

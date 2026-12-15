import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";

interface KpiProps {
  label: ReactNode;
  value: ReactNode;
  /** Texto chico debajo del valor (contexto, fecha, comparación). */
  hint?: ReactNode;
  /** "hero" para el número grande de la página (ej. días de gastos cubiertos). */
  size?: "md" | "hero";
  tone?: "default" | "success" | "warning" | "danger";
  className?: string;
}

const valueTones = {
  default: "text-ink",
  success: "text-emerald-700",
  warning: "text-amber-700",
  danger: "text-red-700",
} as const;

export function Kpi({ label, value, hint, size = "md", tone = "default", className }: KpiProps) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span className="text-xs font-medium uppercase tracking-wide text-ink-muted">{tr(label)}</span>
      <span
        className={cn(
          "tabular font-semibold leading-none tracking-tight",
          size === "hero" ? "text-5xl sm:text-6xl" : "text-2xl",
          valueTones[tone],
        )}
      >
        {tr(value)}
      </span>
      {hint && <span className="text-sm text-ink-muted">{tr(hint)}</span>}
    </div>
  );
}

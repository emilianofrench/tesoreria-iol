import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";

interface CardProps {
  children: ReactNode;
  className?: string;
  /** "lavender" para destacar (ej. KPI principal), "deep" para tarjetas oscuras. */
  tone?: "default" | "lavender" | "deep";
  padding?: "none" | "sm" | "md" | "lg";
}

const tones = {
  default: "bg-white border border-line text-ink",
  lavender: "bg-lavender border border-brand/15 text-ink",
  deep: "bg-brand-deep text-white",
} as const;

const paddings = { none: "", sm: "p-4", md: "p-5", lg: "p-7" } as const;

export function Card({ children, className, tone = "default", padding = "md" }: CardProps) {
  return (
    <section className={cn("rounded-2xl shadow-[0_1px_2px_rgba(28,20,38,0.04)]", tones[tone], paddings[padding], className)}>
      {children}
    </section>
  );
}

interface CardHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Botón o link a la derecha del título. */
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, subtitle, action, className }: CardHeaderProps) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold leading-6">{tr(title)}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{tr(subtitle)}</p>}
      </div>
      {action && <div className="shrink-0">{tr(action)}</div>}
    </div>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";

type AlertTone = "info" | "warning" | "danger" | "success";

const tones: Record<AlertTone, string> = {
  info: "border-brand/20 bg-lavender text-brand-deep",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-red-200 bg-red-50 text-red-900",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
};

const icons: Record<AlertTone, string> = { info: "i", warning: "!", danger: "!", success: "✓" };

interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Avisos en línea: warnings del plan, faltantes, errores de la API. */
export function Alert({ tone = "info", title, children, action, className }: AlertProps) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border p-4 text-sm", tones[tone], className)}>
      <span
        aria-hidden
        className="flex size-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold"
      >
        {tr(icons[tone])}
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{tr(title)}</p>}
        {children && <div className={cn(Boolean(title) && "mt-0.5", "opacity-90")}>{tr(children)}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{tr(action)}</div>}
    </div>
  );
}

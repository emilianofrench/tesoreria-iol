import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";

export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  brand: "bg-lavender text-brand-deep ring-brand/20",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
};

const dots: Record<BadgeTone, string> = {
  neutral: "bg-zinc-400",
  brand: "bg-brand",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  info: "bg-sky-500",
};

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  /** Punto de color a la izquierda (estados). */
  dot?: boolean;
  className?: string;
  title?: string;
}

export function Badge({ children, tone = "neutral", dot = false, className, title }: BadgeProps) {
  return (
    <span
      title={tr(title)}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className={cn("size-1.5 rounded-full", dots[tone])} />}
      {children}
    </span>
  );
}

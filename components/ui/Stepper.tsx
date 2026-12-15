import Link from "next/link";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";

export type StepState = "done" | "current" | "upcoming" | "disabled";

export interface Step {
  href: string;
  label: string;
  state: StepState;
}

/** Pasos numerados conectados. Los pasos "disabled" no son navegables. */
export function Stepper({ steps, className }: { steps: Step[]; className?: string }) {
  return (
    <ol className={cn("flex items-center gap-1 sm:gap-2", className)}>
      {steps.map((step, i) => {
        const content = (
          <>
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                step.state === "current" && "bg-brand text-on-brand",
                step.state === "done" && "bg-lavender text-brand",
                step.state === "upcoming" && "border border-line bg-surface text-ink-muted",
                step.state === "disabled" && "border border-line bg-canvas text-ink-muted/60",
              )}
            >
              {tr(step.state === "done" ? "✓" : i + 1)}
            </span>
            <span
              className={cn(
                "hidden text-sm sm:inline",
                step.state === "current" ? "font-semibold text-ink" : "text-ink-muted",
                step.state === "disabled" && "text-ink-muted/60",
              )}
            >
              {tr(step.label)}
            </span>
          </>
        );

        return (
          <li key={step.href} className="flex items-center gap-1 sm:gap-2">
            {i > 0 && <span aria-hidden className="h-px w-4 bg-line sm:w-8" />}
            {step.state === "disabled" ? (
              <span className="flex cursor-not-allowed items-center gap-2" aria-disabled>
                {content}
              </span>
            ) : (
              <Link
                href={step.href}
                aria-current={step.state === "current" ? "step" : undefined}
                className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-lavender/60"
              >
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}

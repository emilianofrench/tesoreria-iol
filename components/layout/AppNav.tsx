"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { Stepper, type Step } from "@/components/ui/Stepper";

/** Pasos 1 a 4 del flujo (docs/flujo.md). */
const STEPS = [
  { href: "/onboarding", label: "Empresa y política" },
  { href: "/datos", label: "Datos" },
  { href: "/analisis", label: "Análisis" },
  { href: "/plan", label: "Plan" },
] as const;

/** Secciones fuera del stepper. */
const TABS = [
  { href: "/operar", label: "Operar" },
  { href: "/guardian", label: "Guardián" },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Stepper + tabs del header.
 * TODO(F-3/F-4): habilitar cada paso solo cuando el anterior tiene datos
 * (onboarding / calendario / plan). Por ahora los anteriores al actual se marcan como hechos.
 */
export function AppNav() {
  const pathname = usePathname();
  const currentIndex = STEPS.findIndex((s) => isActive(pathname, s.href));

  const steps: Step[] = STEPS.map((s, i) => ({
    ...s,
    state: i === currentIndex ? "current" : currentIndex >= 0 && i < currentIndex ? "done" : "upcoming",
  }));

  return (
    <nav aria-label="Pasos" className="flex flex-wrap items-center justify-between gap-3">
      <Stepper steps={steps} />
      <ul className="flex items-center gap-1">
        {TABS.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={isActive(pathname, t.href) ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium",
                isActive(pathname, t.href) ? "bg-lavender text-brand-deep" : "text-ink-muted hover:bg-lavender/60 hover:text-ink",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Fallback estático mientras resuelve `usePathname` (cacheComponents). */
export function AppNavFallback() {
  return (
    <nav aria-label="Pasos" className="flex items-center justify-between gap-3">
      <Stepper steps={STEPS.map((s) => ({ ...s, state: "upcoming" }))} />
    </nav>
  );
}

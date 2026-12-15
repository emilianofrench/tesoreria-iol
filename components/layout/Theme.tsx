"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY } from "@/lib/boot-script";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";
import { Icon } from "./icons";
import { LangToggle, type ControlTone } from "./LangRoot";

/** Claro (gris y violeta) u oscuro (negro y dorado). Los colores de cada uno están en globals.css. */
export type Theme = "light" | "dark";

const CHANGED = "tesoreria-tema-change";

export const getTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
};
export const useTheme = () => useSyncExternalStore<Theme>(subscribe, getTheme, () => "light");

/** Cambia el modo. Si el navegador puede, el nuevo se abre en círculo desde el ícono. */
function switchTheme(theme: Theme, from: DOMRect) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !document.startViewTransition) return setTheme(theme);
  const x = from.left + from.width / 2;
  const y = from.top + from.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.classList.add("theme-reveal");
  const change = document.startViewTransition(() => setTheme(theme));
  change.ready
    .then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 650, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }))
    .catch(() => undefined); // si se interrumpe, el modo ya quedó cambiado
  void change.finished.finally(() => root.classList.remove("theme-reveal"));
}

function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // sin localStorage el modo dura hasta recargar
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** `tone`: "dark" sobre las barras negras, "surface" sobre el fondo de la página. */
export function ThemeToggle({ tone = "dark" }: { tone?: ControlTone }) {
  const dark = useTheme() === "dark";
  const label = tr(dark ? "Activar modo claro" : "Activar modo oscuro");
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => switchTheme(dark ? "light" : "dark", e.currentTarget.getBoundingClientRect())}
      className={cn(
        "inline-grid size-[30px] shrink-0 place-items-center rounded-full border transition",
        tone === "dark" ? "border-white/15 bg-white/5 text-white/80 hover:text-white" : "border-line bg-surface text-ink-muted hover:text-ink",
      )}
    >
      <Icon name={dark ? "sun" : "moon"} className="size-4" />
    </button>
  );
}

/** Idioma y modo claro u oscuro, siempre juntos y arriba a la derecha. */
export function DisplayControls({ className, tone }: { className?: string; tone?: ControlTone }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <LangToggle tone={tone} />
      <ThemeToggle tone={tone} />
    </div>
  );
}

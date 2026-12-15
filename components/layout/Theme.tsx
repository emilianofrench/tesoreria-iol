"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY } from "@/lib/boot-script";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";
import { Icon } from "./icons";
import { LangToggle } from "./LangRoot";

/** Claro (gris y violeta) u oscuro (negro y dorado). Los colores de cada uno están en globals.css. */
export type Theme = "light" | "dark";

const CHANGED = "tesoreria-tema-change";

export const getTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
};
export const useTheme = () => useSyncExternalStore<Theme>(subscribe, getTheme, () => "light");

function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // sin localStorage el modo dura hasta recargar
  }
  window.dispatchEvent(new Event(CHANGED));
}

function ThemeToggle() {
  const dark = useTheme() === "dark";
  const label = tr(dark ? "Activar modo claro" : "Activar modo oscuro");
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="inline-grid size-[30px] shrink-0 place-items-center rounded-full border border-white/15 bg-white/5 text-white/80 transition hover:text-white"
    >
      <Icon name={dark ? "sun" : "moon"} className="size-4" />
    </button>
  );
}

/** Idioma y modo claro u oscuro, siempre juntos. */
export function DisplayControls({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <LangToggle />
      <ThemeToggle />
    </div>
  );
}

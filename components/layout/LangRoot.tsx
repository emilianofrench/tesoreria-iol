"use client";

import { usePathname, useRouter } from "next/navigation";
import { Fragment, Suspense, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { getLang, savedLang, setLang, subscribeLang, type Lang } from "@/lib/i18n";

const useLang = () => useSyncExternalStore<Lang>(subscribeLang, getLang, () => "es");

/** Envuelve la app: aplica el idioma guardado (o el de /en y ?lang=) y redibuja todo cuando cambia. */
export function LangRoot({ children }: { children: ReactNode }) {
  const lang = useLang();
  useEffect(() => {
    const asked = window.location.pathname === "/en" ? "en" : new URLSearchParams(window.location.search).get("lang");
    void setLang(asked === "en" || asked === "es" ? asked : savedLang());
  }, []);
  return <Fragment key={lang}>{children}</Fragment>;
}

export type ControlTone = "dark" | "surface";

export function LangToggle(props: { className?: string; tone?: ControlTone }) {
  return (
    <Suspense fallback={null}>
      <Toggle {...props} />
    </Suspense>
  );
}

function Toggle({ className, tone = "dark" }: { className?: string; tone?: ControlTone }) {
  const onDark = tone === "dark";
  const lang = useLang();
  const router = useRouter();
  const path = usePathname();
  const pick = (next: Lang) => {
    if (next === lang) return;
    void setLang(next);
    if (path === "/en") router.replace("/");
  };
  return (
    <div role="group" aria-label="Idioma / Language" className={cn("inline-flex rounded-full border p-0.5 text-xs font-semibold", onDark ? "border-white/15 bg-white/5" : "border-line bg-surface", className)}>
      {(["es", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          aria-label={l === "es" ? "Español" : "English"}
          onClick={() => pick(l)}
          className={cn("h-6 rounded-full px-2.5 uppercase transition", lang === l ? (onDark ? "bg-inverse text-on-inverse" : "bg-brand text-on-brand") : onDark ? "text-white/70 hover:text-white" : "text-ink-muted hover:text-ink")}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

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

/** Antes de pintar: si el idioma es inglés, espera a que esté listo para que no se vea el español (máximo 3 s). */
export const LANG_SCRIPT = `try{if(location.pathname==="/en"||/[?&]lang=en/.test(location.search)||(!/[?&]lang=es/.test(location.search)&&/(^|; )lang=en/.test(document.cookie))){var h=document.documentElement;h.classList.add("lang-wait");h.lang="en";setTimeout(function(){h.classList.remove("lang-wait")},3000)}}catch(e){}`;

export function LangToggle(props: { className?: string }) {
  return (
    <Suspense fallback={null}>
      <Toggle {...props} />
    </Suspense>
  );
}

function Toggle({ className }: { className?: string }) {
  const lang = useLang();
  const router = useRouter();
  const path = usePathname();
  const pick = (next: Lang) => {
    if (next === lang) return;
    void setLang(next);
    if (path === "/en") router.replace("/");
  };
  return (
    <div role="group" aria-label="Idioma / Language" className={cn("inline-flex rounded-full border border-white/15 bg-white/5 p-0.5 text-xs font-semibold", className)}>
      {(["es", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          aria-label={l === "es" ? "Español" : "English"}
          onClick={() => pick(l)}
          className={cn("h-6 rounded-full px-2.5 uppercase transition", lang === l ? "bg-white text-brand-deep" : "text-white/70 hover:text-white")}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

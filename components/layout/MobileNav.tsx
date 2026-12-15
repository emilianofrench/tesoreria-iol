"use client";

import { Suspense, useEffect, useState } from "react";
import { Brand } from "./Brand";
import { Icon } from "./icons";
import { IolStatusCard, IolStatusPill } from "./IolStatusPill";
import { NavList, SidebarNav } from "./SidebarNav";
import { LangToggle } from "./LangRoot";
import { ThemeToggle } from "./Theme";
import { tr } from "@/lib/i18n";

/** Barra superior + menú lateral desplegable para pantallas chicas (< lg). */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-brand-deep px-4">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={tr("Abrir menú")}
          aria-expanded={open}
          aria-controls="mobile-menu"
          className="-ml-1 rounded-lg p-1.5 text-white hover:bg-white/10"
        >
          <Icon name="menu" />
        </button>
        <Brand compact />
        <div className="ml-auto flex min-w-0 items-center gap-3">
          <div className="hidden min-w-0 sm:block">
            <IolStatusPill />
          </div>
          <ThemeToggle />
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-40" id="mobile-menu" role="dialog" aria-modal="true" aria-label={tr("Menú")}>
          <button type="button" aria-label={tr("Cerrar menú")} onClick={close} className="absolute inset-0 bg-ink/50" />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-brand-deep shadow-2xl">
            <div className="flex items-center justify-between px-5 pt-4 pb-5">
              <Brand onClick={close} />
              <button type="button" onClick={close} aria-label={tr("Cerrar menú")} className="rounded-lg p-1.5 text-white hover:bg-white/10">
                <Icon name="close" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 pb-4">
              <Suspense fallback={<NavList pathname={null} onNavigate={close} />}>
                <SidebarNav onNavigate={close} />
              </Suspense>
            </div>
            <div className="border-t border-white/10 p-3">
              <LangToggle className="mb-3" />
              <IolStatusCard />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

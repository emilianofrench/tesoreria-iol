"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
}

/** Diálogo modal simple (Escape o clic afuera cierra). */
export function Modal({ open, onClose, title, children, footer, size = "md" }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button type="button" aria-label={tr("Cerrar")} onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div
        className={cn(
          "relative flex max-h-[90vh] w-full flex-col rounded-2xl bg-white shadow-2xl",
          size === "lg" ? "max-w-2xl" : "max-w-md",
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold">{tr(title)}</h2>
          <button type="button" onClick={onClose} aria-label={tr("Cerrar")} className="-m-1 rounded-md p-1 text-ink-muted hover:bg-canvas">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 text-sm">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{tr(footer)}</div>}
      </div>
    </div>
  );
}

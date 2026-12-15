"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { dismissToast, getServerToasts, getToasts, subscribeToasts, type ToastTone } from "@/lib/toast";
import { tr } from "@/lib/i18n";

const tones: Record<ToastTone, string> = {
  error: "border-red-200 bg-surface text-red-900 [&_.dot]:bg-red-500",
  success: "border-emerald-200 bg-surface text-emerald-900 [&_.dot]:bg-emerald-500",
  info: "border-brand/20 bg-surface text-brand [&_.dot]:bg-brand",
};

/** Se monta una vez en el layout. Los toasts se disparan con `toast.error(...)` de lib/toast.ts. */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border p-3 text-sm shadow-lg shadow-ink/10",
            tones[t.tone],
          )}
        >
          <span aria-hidden className="dot mt-1.5 size-2 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            {t.title && <p className="font-semibold">{tr(t.title)}</p>}
            <p className="break-words">{tr(t.message)}</p>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label={tr("Cerrar")}
            className="-m-1 rounded-md p-1 text-ink-muted hover:bg-canvas hover:text-ink"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

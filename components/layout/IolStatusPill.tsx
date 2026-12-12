"use client";

import { useEffect, useState } from "react";
import type { ApiError, IolStatus } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";

const MODE_LABEL: Record<IolStatus["accessMode"], string> = {
  automatic: "Automático",
  confirm: "Confirmar operaciones",
  read_only: "Solo lectura",
  unknown: "Modo desconocido",
};

export type PillState =
  | { kind: "loading" }
  | { kind: "ok"; status: IolStatus }
  | { kind: "error"; message: string };

/** Vista pura: la usa el header y la página de design system. */
export function IolStatusPillView({ state }: { state: PillState }) {
  if (state.kind === "loading") {
    return (
      <Pill dot="bg-white/50" title="Consultando el estado de IOL…">
        <span className="text-white/80">Conectando con IOL…</span>
      </Pill>
    );
  }

  if (state.kind === "error" || !state.status.connected) {
    const message = state.kind === "error" ? state.message : (state.status.error?.message ?? "Sin conexión");
    return (
      <Pill dot="bg-red-400" title={message}>
        <span className="font-semibold">IOL desconectado</span>
        <span className="hidden max-w-56 truncate text-white/70 md:inline">· {message}</span>
      </Pill>
    );
  }

  const { status } = state;
  const modeWarn = status.accessMode !== "confirm";
  return (
    <Pill
      dot={status.mock ? "bg-amber-300" : "bg-emerald-400"}
      title={
        modeWarn
          ? "Recomendamos pasar la cuenta a “Confirmar operaciones”."
          : "Cada operación se confirma con un link de IOL de un solo uso."
      }
    >
      <span className="font-semibold">{status.mock ? "IOL (simulado)" : "IOL conectado"}</span>
      <span className={cn("hidden sm:inline", modeWarn ? "text-amber-200" : "text-white/70")}>
        · {MODE_LABEL[status.accessMode]}
      </span>
      {status.balance && (
        <span className="tabular hidden text-white/70 md:inline">· T0 {formatArs(status.balance.t0)}</span>
      )}
    </Pill>
  );
}

function Pill({ dot, title, children }: { dot: string; title?: string; children: React.ReactNode }) {
  return (
    <span
      title={title}
      className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs text-white ring-1 ring-inset ring-white/15"
    >
      <span aria-hidden className={cn("size-2 rounded-full", dot)} />
      {children}
    </span>
  );
}

/**
 * Estado de IOL en el header: consulta `GET /api/iol/status` al montar.
 * TODO(F-2): pasar a `lib/api-client.ts` (switch de samples) cuando exista.
 */
export function IolStatusPill() {
  const [state, setState] = useState<PillState>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/iol/status", { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (res.ok) {
          setState({ kind: "ok", status: (await res.json()) as IolStatus });
          return;
        }
        const body = (await res.json().catch(() => null)) as ApiError | null;
        setState({
          kind: "error",
          message: body?.error.message ?? (res.status === 404 ? "API de estado no disponible" : `Error ${res.status}`),
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({ kind: "error", message: err instanceof Error ? err.message : "Error de red" });
      });
    return () => controller.abort();
  }, []);

  return <IolStatusPillView state={state} />;
}

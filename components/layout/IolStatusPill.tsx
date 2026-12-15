"use client";

import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import type { IolStatus } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import { tr } from "@/lib/i18n";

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

// ─────────── Datos (una sola consulta compartida) ───────────

let inflight: Promise<IolStatus> | null = null;

/**
 * Estado de IOL (`GET /api/iol/status` o el sample). Si hay varios componentes montados
 * (sidebar y barra mobile), comparten la misma consulta.
 */
function useIolStatus(): PillState {
  const [state, setState] = useState<PillState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    inflight ??= api.getIolStatus({ silent: true }).finally(() => {
      // Permite volver a consultar en la próxima carga de página/montaje.
      setTimeout(() => (inflight = null), 0);
    });
    inflight
      .then((status) => active && setState({ kind: "ok", status }))
      .catch((err: unknown) => active && setState({ kind: "error", message: errorMessage(err) }));
    return () => {
      active = false;
    };
  }, []);

  return state;
}

interface Resolved {
  dot: string;
  title: string;
  detail?: string;
  detailWarn?: boolean;
  balance?: string;
  tooltip: string;
}

function resolve(state: PillState): Resolved {
  if (state.kind === "loading") {
    return { dot: "bg-white/50", title: "Conectando con IOL…", tooltip: "Consultando el estado de IOL…" };
  }
  if (state.kind === "error" || !state.status.connected) {
    const message = state.kind === "error" ? state.message : (state.status.error?.message ?? "Sin conexión");
    return { dot: "bg-red-400", title: "IOL desconectado", detail: message, tooltip: message };
  }
  const { status } = state;
  const modeWarn = status.accessMode !== "confirm";
  return {
    dot: status.mock ? "bg-amber-300" : "bg-emerald-400",
    title: status.mock ? "IOL (simulado)" : "IOL conectado",
    detail: MODE_LABEL[status.accessMode],
    detailWarn: modeWarn,
    balance: status.balance ? `T0 ${formatArs(status.balance.t0)}` : undefined,
    tooltip: modeWarn
      ? "Recomendamos pasar la cuenta a “Confirmar operaciones”."
      : "Cada operación se confirma con un link de IOL de un solo uso.",
  };
}

// ─────────── Vistas puras (para fondos oscuros) ───────────

/** Versión en una línea (barra superior mobile). */
export function IolStatusPillView({ state }: { state: PillState }) {
  const r = resolve(state);
  return (
    <span
      title={tr(r.tooltip)}
      className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs text-white ring-1 ring-inset ring-white/15"
    >
      <Dot className={r.dot} />
      <span className="font-semibold whitespace-nowrap">{tr(r.title)}</span>
      {r.detail && (
        <span className={cn("hidden truncate sm:inline", r.detailWarn ? "text-amber-300" : "text-white/70")}>· {tr(r.detail)}</span>
      )}
      {r.balance && <span className="tabular hidden whitespace-nowrap text-white/70 md:inline">· {tr(r.balance)}</span>}
    </span>
  );
}

/** Versión apilada (pie de la sidebar). */
export function IolStatusCardView({ state }: { state: PillState }) {
  const r = resolve(state);
  return (
    <div title={tr(r.tooltip)} className="rounded-xl bg-white/[0.06] p-3 text-xs text-white ring-1 ring-inset ring-white/10">
      <p className="flex items-center gap-2 font-semibold">
        <Dot className={r.dot} />
        {tr(r.title)}
      </p>
      {r.detail && (
        <p className={cn("mt-1 line-clamp-2 pl-4", r.detailWarn ? "text-amber-300" : "text-white/60")}>{tr(r.detail)}</p>
      )}
      {r.balance && <p className="tabular mt-0.5 pl-4 text-white/60">{tr(r.balance)}</p>}
    </div>
  );
}

function Dot({ className }: { className: string }): ReactNode {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", className)} />;
}

// ─────────── Con datos ───────────

export function IolStatusPill() {
  return <IolStatusPillView state={useIolStatus()} />;
}

export function IolStatusCard() {
  return <IolStatusCardView state={useIolStatus()} />;
}

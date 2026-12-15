"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MissingData } from "@/components/app/MissingData";
import { Alert, Badge, Button, Card, Disclaimer, Modal, MoneyText, SkeletonText, type BadgeTone } from "@/components/ui";
import { api } from "@/lib/api-client";
import { ApiClientError, errorMessage } from "@/lib/api-errors";
import { cn } from "@/lib/cn";
import type { OperationStatus, Plan, ProposedOperation } from "@/lib/contracts";
import { formatArs, formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";
import { tr, tx } from "@/lib/i18n";

const STATUS: Record<OperationStatus, { label: string; tone: BadgeTone }> = {
  proposed: { label: "Propuesta", tone: "neutral" },
  validated: { label: "Validada", tone: "info" },
  awaiting_confirmation: { label: "Esperando tu confirmación en IOL", tone: "warning" },
  sent: { label: "Enviada a IOL", tone: "info" },
  executed: { label: "Ejecutada", tone: "success" },
  rejected: { label: "Rechazada", tone: "danger" },
  expired: { label: "Link vencido", tone: "danger" },
};

function title(op: ProposedOperation): string {
  switch (op.kind) {
    case "caucion":
      return tx`Caución colocadora a ${op.days ?? "?"} días`;
    case "fci_subscription":
      return tx`Suscripción al FCI ${op.asset ?? ""}`;
    case "fci_redemption":
      return tx`Rescate del FCI ${op.asset ?? ""}${op.isTotal ? " (total)" : ""}`;
    case "stock_buy":
      return tx`Compra de ${op.asset ?? ""} (acción / CEDEAR, a mercado)`;
  }
}

type Pending = { op: ProposedOperation; action: "prepare" | "send" };

export interface OperationsPanelProps {
  /** Operación a resaltar y poner primera (ej. el rescate del guardián). */
  focusId?: string | null;
  /** Versión para el chat: sin el instructivo ni el botón Actualizar. */
  compact?: boolean;
  /** Se llama cuando una operación cambia de estado (para que el chat lo cuente). */
  onChange?: (op: ProposedOperation) => void;
}

/** Lista de operaciones con la máquina de estados (Preparar → Confirmar en IOL → Verificar). Cada paso sale de un clic. */
export function OperationsPanel({ focusId, compact = false, onChange }: OperationsPanelProps) {
  const ops = useApi(() => api.getOperations({ silent: true }));
  const plan = useApi(() => api.getPlan({ silent: true }));
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [opErrors, setOpErrors] = useState<Record<string, { message: string; ddjjUrl?: string }>>({});
  const focus = focusId ?? null;

  function replace(op: ProposedOperation) {
    ops.setData((ops.data ?? []).map((o) => (o.id === op.id ? op : o)));
  }

  async function run(op: ProposedOperation, action: "prepare" | "send" | "check") {
    setBusy(op.id);
    setOpErrors(({ [op.id]: _, ...rest }) => rest);
    try {
      const fn = action === "prepare" ? api.prepareOperation : action === "send" ? api.sendOperation : api.checkOperation;
      const next = await fn(op.id, { silent: true });
      replace(next);
      onChange?.(next);
      if (action === "check") {
        if (next.status === "executed") toast.success("IOL confirmó la operación: ejecutada.");
        else toast.info("Todavía no aparece en IOL. Confirmala con el link y volvé a verificar.");
      }
      if (action === "prepare" && next.status === "awaiting_confirmation") toast.info("IOL generó el link de confirmación.");
    } catch (err) {
      const ddjjUrl =
        err instanceof ApiClientError && err.code === "REQUIRES_DDJJ" && typeof err.details === "object" && err.details !== null
          ? (err.details as { ddjjUrl?: string }).ddjjUrl
          : undefined;
      let message = errorMessage(err);
      if (err instanceof ApiClientError) {
        if (err.code === "REQUIRES_DDJJ") message = "Esta operación requiere una declaración jurada; aceptala en IOL. No la aceptamos automáticamente.";
        if (err.code === "OVER_LIMIT") message = tx`Supera el tope por operación. ${err.message}`;
        if (err.code === "BELOW_MINIMUM") message = tx`Está por debajo del mínimo de IOL. ${err.message}`;
      }
      setOpErrors((e) => ({ ...e, [op.id]: { message, ddjjUrl } }));
    } finally {
      setBusy(null);
    }
  }

  if (ops.loading) return <SkeletonText lines={4} />;

  const list = ops.data ?? [];
  const sorted = [...list].sort((a, b) => Number(b.id === focus) - Number(a.id === focus));

  return (
    <div className={cn("flex flex-col", compact ? "gap-3" : "gap-6")}>
      {!compact && (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => void ops.reload()}>
            {tr("Actualizar")}
          </Button>
        </div>
      )}

      {!compact && (
      <Alert tone="info" title={tr("Cómo funciona")}>
        <ol className="mt-1 list-decimal pl-5">
          <li>
            <b>{tr("Preparar")}</b>{tr(": IOL valida la operación (costos y liquidación) sin ejecutarla.")}
          </li>
          <li>
            <b>{tr("Confirmar en IOL")}</b>{tr(": abrís el link de un solo uso de IOL y confirmás ahí.")}
          </li>
          <li>
            <b>{tr("Verificar estado")}</b>{tr(": buscamos la operación en tu cuenta de IOL.")}
          </li>
        </ol>
      </Alert>
      )}

      {ops.error && <Alert tone="danger">{tr(errorMessage(ops.error))}</Alert>}
      {!ops.error && list.length === 0 && (
        <MissingData message={tr("No hay operaciones propuestas. Armá un plan para generarlas.")} href="/plan" cta={tr("Ver el plan")} />
      )}

      <div className="flex flex-col gap-4">
        {sorted.map((op) => (
          <OperationCard
            key={op.id}
            op={op}
            plan={plan.data ?? null}
            focused={op.id === focus}
            busy={busy === op.id}
            error={opErrors[op.id]}
            onPrepare={() => setPending({ op, action: "prepare" })}
            onSend={() => setPending({ op, action: "send" })}
            onCheck={() => void run(op, "check")}
          />
        ))}
      </div>

      {!compact && <Disclaimer kind="advice" />}

      {pending && (
        <Modal
          open
          onClose={() => setPending(null)}
          title={tr(pending.action === "prepare" ? "¿Preparar esta operación en IOL?" : "¿Seguro que querés enviar la orden a IOL?")}
          footer={
            <>
              <Button variant="secondary" onClick={() => setPending(null)}>
                {tr("Cancelar")}
              </Button>
              <Button
                onClick={() => {
                  const { op, action } = pending;
                  setPending(null);
                  void run(op, action);
                }}
              >
                {tr(pending.action === "prepare" ? "Sí, preparar" : "Sí, enviar a IOL")}
              </Button>
            </>
          }
        >
          <p className="font-semibold">{tr(title(pending.op))}</p>
          {pending.op.amount !== undefined && <p className="tabular mt-1 text-2xl font-semibold">{formatArs(pending.op.amount)}</p>}
          <p className="mt-3 text-ink-muted">
            {tr(pending.action === "prepare"
              ? "Vamos a pedirle a IOL que valide la operación (validate_*). En modo “Confirmar operaciones”, IOL devuelve un link de un solo uso: la operación recién se ejecuta cuando la confirmes ahí."
              : "IOL va a ejecutar la operación con los mismos datos que validó. Esta acción no se puede deshacer desde la app.")}
          </p>
          <Disclaimer kind="advice" className="mt-3" />
        </Modal>
      )}
    </div>
  );
}

interface CardProps {
  op: ProposedOperation;
  plan: Plan | null;
  focused: boolean;
  busy: boolean;
  error?: { message: string; ddjjUrl?: string };
  onPrepare: () => void;
  onSend: () => void;
  onCheck: () => void;
}

function OperationCard({ op, plan, focused, busy, error, onPrepare, onSend, onCheck }: CardProps) {
  const st = STATUS[op.status];
  const suggestion = plan?.suggestions.find((s) => s.id === op.suggestionId);
  const v = op.validation;
  const url = op.confirmation?.url ?? v?.confirmationUrl;
  const expiresAt = op.confirmation?.expiresAt ?? v?.expiresAt;

  return (
    <Card className={cn(focused && "ring-2 ring-brand")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">{tr(title(op))}</h2>
            <Badge tone={st.tone} dot>
              {tr(st.label)}
            </Badge>
            {op.source === "guardian" && <Badge tone="brand">{tr("Guardián")}</Badge>}
          </div>
          {op.amount !== undefined && <MoneyText amount={op.amount} className="mt-1 block text-2xl font-semibold" />}
          {suggestion && <p className="mt-1 max-w-2xl text-sm text-ink-muted">{tr(suggestion.reasonText)}</p>}
          {op.source === "guardian" && !suggestion && (
            <p className="mt-1 text-sm text-ink-muted">{tr("Rescate propuesto por el guardián para cubrir un pago imprevisto. Por el tope por operación, hoy se ejecuta este tramo.")}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {op.status === "proposed" && (
            <Button loading={busy} onClick={onPrepare}>
              {tr("Preparar")}
            </Button>
          )}
          {op.status === "validated" && (
            <Button loading={busy} onClick={onSend}>
              {tr("Enviar a IOL")}
            </Button>
          )}
          {op.status === "awaiting_confirmation" && url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand hover:bg-brand-hover">
              {tr("Confirmar en IOL ↗")}
            </a>
          )}
          {(op.status === "awaiting_confirmation" || op.status === "sent") && (
            <Button variant="secondary" loading={busy} onClick={onCheck}>
              {tr("Verificar estado")}
            </Button>
          )}
        </div>
      </div>

      {op.status === "awaiting_confirmation" && expiresAt && <Countdown expiresAt={expiresAt} />}

      {error && (
        <Alert tone="danger" className="mt-4" action={error.ddjjUrl && <a className="font-semibold underline" href={error.ddjjUrl} target="_blank" rel="noopener noreferrer">{tr("Ver DDJJ en IOL")}</a>}>
          {tr(error.message)}
        </Alert>
      )}

      {v && (
        <div className="mt-4 grid gap-3 rounded-xl bg-canvas p-3 text-sm sm:grid-cols-4">
          <Field label={tr("Validación")}>{tr(v.flow === "confirmation" ? "Con link de confirmación" : "Estándar")}</Field>
          <Field label={tr("Costos")}>{tr(v.fees !== undefined ? formatArs(v.fees) : "—")}</Field>
          <Field label={tr("Liquidación")}>{tr(v.settlementDate ? formatDate(v.settlementDate) : "—")}</Field>
          <Field label={tr("Neto")}>{tr(v.netAmount !== undefined ? formatArs(v.netAmount) : "—")}</Field>
          <details className="sm:col-span-4">
            <summary className="cursor-pointer text-xs text-ink-muted">{tr("Respuesta completa de IOL")}</summary>
            <pre className="mt-2 max-h-60 overflow-auto rounded-lg bg-surface p-2 text-[11px]">{tr(JSON.stringify(v.raw, null, 2))}</pre>
          </details>
        </div>
      )}

      {op.history.length > 1 && (
        <ol className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
          {op.history.map((h, i) => (
            <li key={i}>
              {tr(new Date(h.at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }))} · {tr(STATUS[h.status].label)}
              {tr(h.note ? ` (${h.note})` : "")}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-ink-muted">{tr(label)}</p>
      <p className="tabular font-medium">{children}</p>
    </div>
  );
}

function Countdown({ expiresAt }: { expiresAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, new Date(expiresAt).getTime() - now);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return (
    <p className={cn("mt-3 text-sm", left < 120_000 ? "text-red-700" : "text-amber-800")}>
      {tr(left > 0 ? tx`El link de IOL vence en ${m}:${String(s).padStart(2, "0")}.` : "El link de IOL venció: volvé a preparar la operación.")}
    </p>
  );
}

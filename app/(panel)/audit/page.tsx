"use client";

import { useState } from "react";
import { PageLoading } from "@/components/app/MissingData";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, type BadgeTone } from "@/components/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/api-errors";
import type { AuditEntry } from "@/lib/contracts";
import { useApi } from "@/lib/use-api";
import { getLang, tr } from "@/lib/i18n";

const ACTION: Record<AuditEntry["action"], { label: string; tone: BadgeTone }> = {
  propose: { label: "Propuesta", tone: "neutral" },
  validate: { label: "Validación", tone: "info" },
  send: { label: "Envío", tone: "warning" },
  status: { label: "Estado", tone: "success" },
  guardian: { label: "Guardián", tone: "brand" },
  guardian_late_collection: { label: "Cobranza atrasada", tone: "brand" },
  upload: { label: "Carga", tone: "neutral" },
  policy: { label: "Política", tone: "neutral" },
};

export default function AuditPage() {
  const [limit, setLimit] = useState(50);
  const audit = useApi(() => api.getAudit(200, { silent: true }));
  const [open, setOpen] = useState<number | null>(null);

  if (audit.loading && !audit.data) return <PageLoading />;
  const rows = (audit.data ?? []).slice(0, limit);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={tr("Registro de auditoría")}
        subtitle={tr("Cada propuesta, validación, envío y resultado queda registrado con fecha, parámetros, respuesta y motivo.")}
        actions={
          <Button variant="secondary" onClick={() => void audit.reload()}>
            {tr("Actualizar")}
          </Button>
        }
      />
      {audit.error && <Alert tone="danger">{tr(errorMessage(audit.error))}</Alert>}
      <Card padding="none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-canvas text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-2 font-medium">{tr("Fecha y hora")}</th>
                <th className="px-3 py-2 font-medium">{tr("Acción")}</th>
                <th className="px-3 py-2 font-medium">{tr("Operación")}</th>
                <th className="px-3 py-2 font-medium">{tr("Motivo")}</th>
                <th className="px-5 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-ink-muted">
                    {tr("Todavía no hay registros.")}
                  </td>
                </tr>
              )}
              {rows.map((e, i) => (
                <FragmentRow key={i} e={e} open={open === i} toggle={() => setOpen(open === i ? null : i)} />
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {(audit.data?.length ?? 0) > limit && (
        <div className="flex justify-center">
          <Button variant="ghost" onClick={() => setLimit(limit + 50)}>
            {tr("Ver más")}
          </Button>
        </div>
      )}
    </div>
  );
}

function FragmentRow({ e, open, toggle }: { e: AuditEntry; open: boolean; toggle: () => void }) {
  const a = ACTION[e.action] ?? { label: e.action, tone: "neutral" as const };
  return (
    <>
      <tr className="border-b border-line/60 align-top">
        <td className="tabular px-5 py-2 whitespace-nowrap">
          {tr(new Date(e.at).toLocaleString(getLang() === "en" ? "en-US" : "es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "medium" }))}
        </td>
        <td className="px-3 py-2">
          <Badge tone={a.tone}>{tr(a.label)}</Badge>
        </td>
        <td className="px-3 py-2 font-mono text-xs">{tr(e.operationId ?? "—")}</td>
        <td className="px-3 py-2">{tr(e.reason)}</td>
        <td className="px-5 py-2 text-right">
          <button type="button" onClick={toggle} className="text-xs font-medium text-brand hover:underline">
            {tr(open ? "Ocultar" : "Detalle")}
          </button>
        </td>
      </tr>
      {open && (
        <tr className="border-b border-line/60 bg-canvas">
          <td colSpan={5} className="px-5 py-3">
            <div className="grid gap-3 md:grid-cols-2">
              <Json title={tr("Parámetros")} value={e.params} />
              <Json title={tr("Respuesta")} value={e.response} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Json({ title, value }: { title: string; value: unknown }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-ink-muted">{tr(title)}</p>
      <pre className="max-h-64 overflow-auto rounded-lg bg-surface p-2 text-[11px]">{tr(JSON.stringify(value, null, 2))}</pre>
    </div>
  );
}

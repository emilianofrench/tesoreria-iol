"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { FlowSteps } from "@/components/app/FlowSteps";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, CardHeader, MoneyText } from "@/components/ui";
import { api } from "@/lib/api-client";
import { ApiClientError } from "@/lib/api-errors";
import { cn } from "@/lib/cn";
import type { CalendarRow, CanonicalColumn, FlowUploadResult, MonthlyFlowRow, RowError } from "@/lib/contracts";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { MappingModal } from "@/components/app/MappingModal";
import { PaymentsEditor } from "@/components/app/PaymentsEditor";
import { todayBA } from "@/components/chat/intents";
import { trackEvent } from "@/lib/events";
import { tr, tx } from "@/lib/i18n";

const RECURRENCE_LABEL: Record<CalendarRow["recurrencia"], string> = { unica: "única", mensual: "mensual", quincenal: "quincenal" };

export default function DatosPage() {
  const router = useRouter();
  const [calRows, setCalRows] = useState<CalendarRow[] | null>(null);
  const [calErrors, setCalErrors] = useState<RowError[]>([]);
  const [calSaved, setCalSaved] = useState(false);
  /** Con el editor abierto guarda la fecha de hoy; null = cerrado. */
  const [editing, setEditing] = useState<string | null>(null);
  const [flowRows, setFlowRows] = useState<MonthlyFlowRow[] | null>(null);
  const [flowErrors, setFlowErrors] = useState<RowError[]>([]);
  const [pendingMapping, setPendingMapping] = useState<FlowUploadResult | null>(null);
  const [busy, setBusy] = useState<null | "cal" | "flow" | "sample" | "raras">(null);

  useEffect(() => {
    api
      .getCalendar({ silent: true })
      .then((c) => {
        if (c && c.rows.length) {
          setCalRows(c.rows);
          setCalSaved(true);
        }
      })
      .catch(() => undefined);
  }, []);

  async function uploadCalendar(file: File) {
    setBusy("cal");
    try {
      const res = await api.uploadCalendar(file);
      setEditing(null);
      setCalRows(res.rows);
      setCalErrors(res.errors);
      setCalSaved(res.saved);
      if (res.saved) toast.success(tx`Calendario cargado: ${res.rows.length} filas.`);
    } catch {
      /* toast */
    } finally {
      setBusy(null);
    }
  }

  function handleFlowResult(res: FlowUploadResult) {
    setFlowErrors(res.errors);
    if (res.status === "needs_mapping" && res.proposal && res.uploadId) {
      setPendingMapping(res);
      return;
    }
    if (res.rows) setFlowRows(res.rows);
    if (res.saved) toast.success(tx`Flujo de caja cargado: ${res.rows?.length ?? 0} meses.`);
  }

  async function uploadFlow(file: File) {
    setBusy("flow");
    try {
      handleFlowResult(await api.uploadFlow(file));
    } catch {
      /* toast */
    } finally {
      setBusy(null);
    }
  }

  async function useSamples() {
    setBusy("sample");
    try {
      const cal = await api.loadSampleCalendar();
      setEditing(null);
      setCalRows(cal.rows);
      setCalErrors(cal.errors);
      setCalSaved(cal.saved);
      handleFlowResult(await api.loadSampleFlow());
      toast.success("Cargamos los datos de Distribuidora del Sur SRL.");
    } catch {
      /* toast */
    } finally {
      setBusy(null);
    }
  }

  async function tryWeirdColumns() {
    setBusy("raras");
    try {
      const res = await fetch("/api/samples/flujo-columnas-raras.xlsx");
      if (!res.ok) throw new ApiClientError("NOT_FOUND", "No se pudo descargar el ejemplo", res.status);
      const file = new File([await res.blob()], "flujo-columnas-raras.xlsx");
      handleFlowResult(await api.uploadFlow(file));
    } catch (err) {
      if (!(err instanceof ApiClientError && err.status !== 404)) toast.error("No se pudo cargar el ejemplo con columnas raras.");
    } finally {
      setBusy(null);
    }
  }

  async function confirmMapping(mapping: Record<string, CanonicalColumn>) {
    if (!pendingMapping?.uploadId) return;
    try {
      const res = await api.confirmFlowMapping(pendingMapping.uploadId, mapping);
      setPendingMapping(null);
      handleFlowResult(res);
    } catch {
      /* toast */
    }
  }

  const errorsByRow = new Map<number, RowError[]>();
  for (const e of calErrors) errorsByRow.set(e.rowNumber, [...(errorsByRow.get(e.rowNumber) ?? []), e]);

  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={1} />
      <PageHeader
        title={tr("Datos de la empresa")}
        subtitle={tr("Subí o cargá a mano el calendario de pagos (obligatorio) y el flujo de caja mensual (opcional, mejora el gasto promedio).")}
        actions={
          <Button variant="secondary" loading={busy === "sample"} onClick={useSamples}>
            {tr("Usar datos de ejemplo")}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={tr("Calendario de pagos")}
            subtitle="fecha · concepto · monto · tipo · recurrencia"
            action={calSaved ? <Badge tone="success" dot>{tr("Guardado")}</Badge> : <Badge tone="warning">{tr("Obligatorio")}</Badge>}
          />
          <Dropzone accept=".xlsx,.csv" busy={busy === "cal"} onFile={uploadCalendar} />
          <p className="mt-2 text-xs text-ink-muted">
            {tr("Plantillas:")}{" "}
            <a className="text-brand hover:underline" href={api.sampleFileUrl("calendario.xlsx")}>
              calendario.xlsx
            </a>{" "}
            ·{" "}
            <a className="text-brand hover:underline" href={api.sampleFileUrl("calendario.csv")}>
              calendario.csv
            </a>
          </p>
          {!calRows?.length && !editing && (
            <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => setEditing(todayBA())}>
              {tr("No tengo Excel: cargar los pagos a mano")}
            </Button>
          )}
        </Card>

        <Card>
          <CardHeader
            title={tr("Flujo de caja mensual")}
            subtitle="mes · ingresos · sueldos · proveedores · impuestos · alquiler · otros"
            action={flowRows ? <Badge tone="success" dot>{tr("Guardado")}</Badge> : <Badge>{tr("Opcional")}</Badge>}
          />
          <Dropzone accept=".xlsx,.csv" busy={busy === "flow"} onFile={uploadFlow} />
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
            {tr("Plantilla:")}{" "}
            <a className="text-brand hover:underline" href={api.sampleFileUrl("flujo.xlsx")}>
              flujo.xlsx
            </a>
            <span>·</span>
            <button type="button" className="text-brand hover:underline disabled:opacity-50" disabled={busy !== null} onClick={tryWeirdColumns}>
              {tr(busy === "raras" ? "Leyendo…" : "Probar con columnas con otros nombres")}
            </button>
          </p>
        </Card>
      </div>

      {calErrors.length > 0 && (
        <Alert tone="danger" title={tx`El calendario tiene ${calErrors.length} error(es); no se guardó.`}>
          {tr("Corregí las filas marcadas y volvé a subirlo.")}
          <ul className="mt-2 list-disc pl-5">
            {calErrors.map((e, i) => (
              <li key={i}>
                {tr("Fila")} {e.rowNumber}
                {tr(e.column ? ` (${e.column})` : "")}: {tr(e.message)}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {editing && (
        <Card>
          <CardHeader title={tr("Pagos y cobranzas")} subtitle={tr("Lo mensual y lo quincenal se repite solo a partir de su fecha.")} />
          <PaymentsEditor
            rows={calSaved ? (calRows ?? []) : []}
            today={editing}
            onCancel={() => setEditing(null)}
            onSaved={(rows) => {
              trackEvent("pagos_a_mano");
              setCalRows(rows);
              setCalErrors([]);
              setCalSaved(true);
              setEditing(null);
              toast.success("Guardamos tus pagos. Recalculá el plan para aplicarlos.");
            }}
          />
        </Card>
      )}

      {!editing && calRows && calRows.length > 0 && (
        <Card padding="none">
          <div className="px-5 pt-5">
            <CardHeader
              title={tr("Vista previa del calendario")}
              subtitle={tx`${calRows.length} filas leídas`}
              action={
                calSaved && (
                  <Button variant="secondary" size="sm" onClick={() => setEditing(todayBA())}>
                    {tr("Editar")}
                  </Button>
                )
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y border-line bg-canvas text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th className="px-5 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">{tr("Fecha")}</th>
                  <th className="px-3 py-2 font-medium">{tr("Concepto")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Monto")}</th>
                  <th className="px-3 py-2 font-medium">{tr("Tipo")}</th>
                  <th className="px-3 py-2 font-medium">{tr("Recurrencia")}</th>
                  <th className="px-5 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {calRows.map((r) => {
                  const errs = errorsByRow.get(r.rowNumber);
                  return (
                    <tr key={r.rowNumber} className={cn("border-b border-line/60", errs && "bg-red-50")}>
                      <td className="px-5 py-2 text-ink-muted">{r.rowNumber}</td>
                      <td className="tabular px-3 py-2">{formatDate(r.fecha)}</td>
                      <td className="px-3 py-2">{tr(r.concepto)}</td>
                      <td className="px-3 py-2 text-right">
                        <MoneyText amount={r.tipo === "egreso" ? -r.monto : r.monto} signed />
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={r.tipo === "ingreso" ? "success" : "danger"}>{tr(r.tipo)}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone="brand">{tr(RECURRENCE_LABEL[r.recurrencia])}</Badge>
                      </td>
                      <td className="px-5 py-2 text-xs text-red-700">{tr(errs?.map((e) => e.message).join(" · "))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {flowErrors.length > 0 && (
        <Alert tone="danger" title={tr("El flujo de caja tiene errores")}>
          <ul className="list-disc pl-5">
            {flowErrors.map((e, i) => (
              <li key={i}>
                {tr("Fila")} {e.rowNumber}
                {tr(e.column ? ` (${e.column})` : "")}: {tr(e.message)}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {flowRows && flowRows.length > 0 && <FlowPreview rows={flowRows} />}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {!calSaved && <span className="text-sm text-ink-muted">{tr("Cargá el calendario para seguir.")}</span>}
        <Button size="lg" disabled={!calSaved} onClick={() => router.push("/analisis")}>
          {tr("Analizar")}
        </Button>
      </div>

      {pendingMapping?.proposal && (
        <MappingModal proposal={pendingMapping.proposal} onCancel={() => setPendingMapping(null)} onConfirm={confirmMapping} />
      )}
    </div>
  );
}

function FlowPreview({ rows }: { rows: MonthlyFlowRow[] }) {
  const categories = [...new Set(rows.flatMap((r) => Object.keys(r.gastos)))];
  return (
    <Card padding="none">
      <div className="px-5 pt-5">
        <CardHeader title={tr("Vista previa del flujo de caja")} subtitle={tx`${rows.length} meses`} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-line bg-canvas text-left text-xs uppercase tracking-wide text-ink-muted">
              <th className="px-5 py-2 font-medium">{tr("Mes")}</th>
              <th className="px-3 py-2 text-right font-medium">{tr("Ingresos")}</th>
              {categories.map((c) => (
                <th key={c} className="px-3 py-2 text-right font-medium capitalize">
                  {tr(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.mes} className="border-b border-line/60">
                <td className="tabular px-5 py-2">{tr(r.mes)}</td>
                <td className="px-3 py-2 text-right">
                  <MoneyText amount={r.ingresos} compact />
                </td>
                {categories.map((c) => (
                  <td key={c} className="px-3 py-2 text-right">
                    <MoneyText amount={r.gastos[c] ?? 0} compact />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Dropzone({ accept, busy, onFile }: { accept: string; busy: boolean; onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onClick={() => input.current?.click()}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
        over ? "border-brand bg-lavender" : "border-line bg-canvas hover:border-brand/50",
      )}
    >
      <span className="text-sm font-medium text-ink">{tr(busy ? "Leyendo archivo…" : "Arrastrá el archivo o hacé clic")}</span>
      <span className="text-xs text-ink-muted">{tr(".xlsx o .csv")}</span>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

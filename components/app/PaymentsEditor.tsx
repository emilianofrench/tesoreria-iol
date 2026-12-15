"use client";

import { useState } from "react";
import { Icon } from "@/components/layout/icons";
import { Alert, ArsInput, Button } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { CalendarRow, CalendarRowInput, FlowType, Recurrence, RowError } from "@/lib/contracts";
import { MAX_AMOUNT } from "@/lib/engine/idle-cash";
import { tr, tx } from "@/lib/i18n";

type Draft = CalendarRowInput & { key: number; isNew?: boolean };

const input = "h-9 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
/** Ancho de la tabla: en pantallas o tarjetas angostas, cada pago se ve como una ficha. */
const COLS = "@2xl:grid-cols-[8.75rem_minmax(0,1fr)_8rem_6.5rem_7.25rem_2rem]";

const blank = (d: Draft) => !d.fecha && !d.concepto.trim() && !d.monto;
const complete = (d: Draft) => Boolean(d.fecha && d.concepto.trim() && d.monto);

interface Props {
  rows: CalendarRow[];
  /** Pagos leídos del chat: se muestran solos, y el resto queda detrás de un botón. */
  drafts?: CalendarRowInput[];
  /** Hoy en Buenos Aires, para avisar si una fecha única ya pasó. */
  today: string;
  onSaved: (rows: CalendarRow[]) => void;
  onCancel?: () => void;
}

export function PaymentsEditor({ rows, drafts, today, onSaved, onCancel }: Props) {
  const [items, setItems] = useState<Draft[]>(() => {
    const added: CalendarRowInput[] = drafts ?? (rows.length ? [] : [{ fecha: "", concepto: "", monto: 0, tipo: "egreso", recurrencia: "unica" }]);
    return [
      ...added.map((d) => ({ ...d, isNew: true })),
      ...rows.map(({ fecha, concepto, monto, tipo, recurrencia }) => ({ fecha, concepto, monto, tipo, recurrencia })).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    ].map((d, key) => ({ ...d, key }));
  });
  const [showAll, setShowAll] = useState(!drafts);
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<RowError[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const shown = showAll ? items : items.filter((d) => d.isNew);
  const hidden = items.length - shown.length;
  const toSave = items.filter((d) => !blank(d));
  const incomplete = toSave.some((d) => !complete(d));

  const edit = (key: number, patch: Partial<CalendarRowInput>) => setItems((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const remove = (key: number) => setItems((list) => list.filter((d) => d.key !== key));
  const add = () =>
    setItems((list) => [...list, { key: Math.max(-1, ...list.map((d) => d.key)) + 1, isNew: true, fecha: "", concepto: "", monto: 0, tipo: "egreso", recurrencia: "unica" }]);

  async function save() {
    setChecked(true);
    setErrors([]);
    if (incomplete || toSave.length === 0) return;
    setSaving(true);
    try {
      const res = await api.saveCalendar(toSave.map(({ fecha, concepto, monto, tipo, recurrencia }) => ({ fecha, concepto, monto, tipo, recurrencia })));
      if (!res.saved) return setErrors(res.errors);
      setDone(true);
      onSaved(res.rows);
    } catch {
      /* toast */
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={cn("@container flex flex-col gap-3", done && "pointer-events-none opacity-60")} inert={done}>
      <div aria-hidden className={cn("hidden gap-2 px-1 text-[11px] font-medium text-ink-muted @2xl:grid", COLS)}>
        <span>{tr("Fecha")}</span>
        <span>{tr("Concepto")}</span>
        <span>{tr("Monto")}</span>
        <span>{tr("Tipo")}</span>
        <span>{tr("Se repite")}</span>
      </div>
      <ul className="flex flex-col gap-3 @2xl:gap-1.5">
        {shown.map((d, i) => {
          const bad = (missing: boolean) => cn(input, checked && !blank(d) && missing && "border-red-400 bg-red-50");
          const n = tx`pago ${i + 1}`;
          return (
            <li key={d.key} className="rounded-xl border border-line p-3 @2xl:border-0 @2xl:p-0 @2xl:px-1">
              <div className={cn("grid grid-cols-2 items-center gap-2", COLS)}>
                <input type="date" aria-label={tx`Fecha del ${n}`} className={bad(!d.fecha)} value={d.fecha} onChange={(e) => edit(d.key, { fecha: e.target.value })} />
                <input
                  type="text"
                  aria-label={tx`Concepto del ${n}`}
                  placeholder={tr("Alquiler, sueldos…")}
                  maxLength={80}
                  className={cn(bad(!d.concepto.trim()), "order-first col-span-2 @2xl:order-none @2xl:col-span-1")}
                  value={d.concepto}
                  onChange={(e) => edit(d.key, { concepto: e.target.value })}
                />
                <ArsInput aria-label={tx`Monto del ${n}, en pesos`} className={cn(bad(!d.monto), "tabular text-right")} max={MAX_AMOUNT} value={d.monto} onChange={(monto) => edit(d.key, { monto })} />
                <select aria-label={tx`Tipo del ${n}`} className={input} value={d.tipo} onChange={(e) => edit(d.key, { tipo: e.target.value as FlowType })}>
                  <option value={tr("egreso")}>{tr("Pago")}</option>
                  <option value={tr("ingreso")}>{tr("Cobro")}</option>
                </select>
                <select aria-label={tx`Repetición del ${n}`} className={input} value={d.recurrencia} onChange={(e) => edit(d.key, { recurrencia: e.target.value as Recurrence })}>
                  <option value={tr("unica")}>{tr("Una vez")}</option>
                  <option value={tr("mensual")}>{tr("Mensual")}</option>
                  <option value={tr("quincenal")}>{tr("Quincenal")}</option>
                </select>
                <button
                  type="button"
                  aria-label={tx`Borrar ${d.concepto.trim() || n}`}
                  onClick={() => remove(d.key)}
                  className="col-span-2 flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs text-ink-muted hover:bg-red-50 hover:text-red-700 @2xl:col-span-1"
                >
                  <Icon name="x" className="size-4" />
                  <span className="@2xl:hidden">{tr("Borrar")}</span>
                </button>
              </div>
              {d.recurrencia === "unica" && d.fecha && d.fecha < today && <p className="mt-1 text-xs text-amber-700">{tr("Esta fecha ya pasó: no entra en el plan.")}</p>}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={add}>
          {tr("+ Agregar otro")}
        </Button>
        {hidden > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
            {tr("Ver y editar")} {tr(hidden === 1 ? "el otro" : tx`los otros ${hidden}`)}
          </Button>
        )}
      </div>

      {checked && incomplete && <p role="alert" className="text-sm text-red-700">{tr("Completá lo marcado en rojo: cada pago necesita fecha, concepto y monto.")}</p>}
      {checked && toSave.length === 0 && <p role="alert" className="text-sm text-red-700">{tr("Cargá al menos un pago para guardar.")}</p>}
      {errors.length > 0 && (
        <Alert tone="danger" title={tr("No se guardó")}>
          {tr(errors.map((e) => e.message).join(" "))}
        </Alert>
      )}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            {tr("Cancelar")}
          </Button>
        )}
        <Button onClick={save} loading={saving}>
          {tr(done ? "Guardado ✓" : "Guardar")}
        </Button>
      </div>
    </div>
  );
}

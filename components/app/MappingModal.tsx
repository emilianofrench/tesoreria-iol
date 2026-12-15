"use client";

import { useState } from "react";
import { Badge, Button, Modal } from "@/components/ui";
import type { CanonicalColumn, ColumnMappingProposal } from "@/lib/contracts";
import { formatPct } from "@/lib/format";
import { tr } from "@/lib/i18n";

const CANONICAL: { id: CanonicalColumn; label: string }[] = [
  { id: "mes", label: "Mes" },
  { id: "ingresos", label: "Ingresos" },
  { id: "sueldos", label: "Sueldos" },
  { id: "proveedores", label: "Proveedores" },
  { id: "impuestos", label: "Impuestos" },
  { id: "alquiler", label: "Alquiler" },
  { id: "otros", label: "Otros gastos" },
  { id: "ignorar", label: "Ignorar columna" },
];

function confidenceTone(c: number) {
  if (c >= 0.8) return { tone: "success" as const, label: "alta" };
  if (c >= 0.5) return { tone: "warning" as const, label: "media" };
  return { tone: "danger" as const, label: "baja" };
}

interface Props {
  proposal: ColumnMappingProposal;
  onCancel: () => void;
  onConfirm: (mapping: Record<string, CanonicalColumn>) => Promise<void>;
}

/** F-9 · Las columnas del Excel no coinciden: Claude propone el mapeo y el usuario lo confirma o corrige. */
export function MappingModal({ proposal, onCancel, onConfirm }: Props) {
  const [mapping, setMapping] = useState<Record<string, CanonicalColumn>>({ ...proposal.mapping });
  const [saving, setSaving] = useState(false);
  const hasMes = Object.values(mapping).includes("mes");

  async function confirm() {
    setSaving(true);
    try {
      await onConfirm(mapping);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onCancel}
      title={tr("Revisá cómo leímos tu flujo de caja")}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {tr("Cancelar")}
          </Button>
          <Button loading={saving} disabled={!hasMes} onClick={confirm}>
            {tr("Confirmar mapeo")}
          </Button>
        </>
      }
    >
      <p className="mb-4 text-ink-muted">
        {tr("Las columnas no tienen los nombres esperados. La IA propuso a qué corresponde cada una; corregí lo que haga falta. Las cuentas las hace el código con el mapeo que confirmes.")}
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
            <th className="py-2 pr-3 font-medium">{tr("Columna del archivo")}</th>
            <th className="py-2 pr-3 font-medium">{tr("Corresponde a")}</th>
            <th className="py-2 font-medium">{tr("Confianza")}</th>
          </tr>
        </thead>
        <tbody>
          {proposal.sourceColumns.map((col) => {
            const c = confidenceTone(proposal.confidence[col] ?? 0);
            return (
              <tr key={col} className="border-b border-line/60">
                <td className="py-2 pr-3 font-medium">{tr(col)}</td>
                <td className="py-2 pr-3">
                  <select
                    className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm focus:border-brand focus:outline-none"
                    value={mapping[col] ?? "ignorar"}
                    onChange={(e) => setMapping({ ...mapping, [col]: e.target.value as CanonicalColumn })}
                  >
                    {CANONICAL.map((o) => (
                      <option key={o.id} value={o.id}>
                        {tr(o.label)}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2">
                  <Badge tone={c.tone} dot>
                    {tr(c.label)} · {formatPct(Math.round((proposal.confidence[col] ?? 0) * 100))}
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!hasMes && <p className="mt-3 text-sm text-red-700">{tr("Falta indicar qué columna es el mes.")}</p>}
    </Modal>
  );
}

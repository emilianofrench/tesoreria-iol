"use client";

import { useSyncExternalStore } from "react";
import { FlowSteps } from "@/components/app/FlowSteps";
import { OperationsPanel } from "@/components/app/OperationsPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { tr } from "@/lib/i18n";

const noSubscribe = () => () => {};

export default function OperarPage() {
  // ?op=<id> resalta una operación. En el servidor no hay URL: null (sin desajuste de hidratación).
  const focus = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("op"),
    () => null,
  );
  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={4} />
      <PageHeader title={tr("Operaciones")} subtitle={tr("Nada se ejecuta solo: preparás, IOL valida y vos confirmás con el link de un solo uso.")} />
      <OperationsPanel focusId={focus} />
    </div>
  );
}

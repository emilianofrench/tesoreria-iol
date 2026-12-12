"use client";

import { useEffect, useState } from "react";
import { FlowSteps } from "@/components/app/FlowSteps";
import { OperationsPanel } from "@/components/app/OperationsPanel";
import { PageHeader } from "@/components/layout/PageHeader";

export default function OperarPage() {
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => {
    setFocus(new URLSearchParams(window.location.search).get("op"));
  }, []);
  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={4} />
      <PageHeader title="Operaciones" subtitle="Nada se ejecuta solo: preparás, IOL valida y vos confirmás con el link de un solo uso." />
      <OperationsPanel focusId={focus} />
    </div>
  );
}

import { cn } from "@/lib/cn";

/** Avisos obligatorios: "No es asesoramiento financiero" y "estimación, no garantía". */
export function Disclaimer({ kind = "both", className }: { kind?: "advice" | "estimate" | "both"; className?: string }) {
  const parts: string[] = [];
  if (kind !== "estimate") parts.push("No es asesoramiento financiero.");
  if (kind !== "advice") parts.push("Los montos proyectados son una estimación, no garantía.");
  return <p className={cn("text-xs text-ink-muted", className)}>{parts.join(" ")}</p>;
}

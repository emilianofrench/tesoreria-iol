import type { Suggestion } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { formatTna } from "@/lib/format";
import { Badge } from "./Badge";

interface RateTextProps {
  /** TNA decimal (0.32 = 32 %). `null` = IOL no informó tasa. */
  tna: number | null;
  /** Origen de la tasa; si no es "iol" se marca con un badge. */
  source?: Suggestion["tnaSource"];
  /** TNA de referencia a mostrar cuando `tna` es null (MarketSnapshot.fallbackTna). */
  fallbackTna?: number;
  className?: string;
}

/**
 * TNA con el badge "referencia" cuando no viene de IOL (mercado cerrado / fallback)
 * o "estimada" cuando es una estimación de la política (ej. FCI).
 */
export function RateText({ tna, source, fallbackTna, className }: RateTextProps) {
  const value = tna ?? fallbackTna ?? null;
  const resolvedSource = tna === null ? "fallback" : (source ?? "iol");

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="tabular whitespace-nowrap font-medium">
        {value === null ? "—" : `TNA ${formatTna(value)}`}
      </span>
      {resolvedSource === "fallback" && (
        <Badge tone="warning" title="IOL no informó tasa (mercado cerrado). Se usa una TNA de referencia.">
          referencia
        </Badge>
      )}
      {resolvedSource === "estimada" && (
        <Badge tone="info" title="TNA estimada según la política de tesorería.">
          estimada
        </Badge>
      )}
    </span>
  );
}

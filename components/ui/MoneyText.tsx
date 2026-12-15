import type { Ars } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { formatArs, formatArsCompact } from "@/lib/format";
import { tr } from "@/lib/i18n";

interface MoneyTextProps {
  amount: Ars;
  /** `$ 23,5 M` en vez de `$ 23.500.000`. */
  compact?: boolean;
  /** Colorea verde/rojo según el signo y antepone `+` a los positivos. */
  signed?: boolean;
  className?: string;
}

/** Monto en pesos con formato `$ 1.234.567`. */
export function MoneyText({ amount, compact = false, signed = false, className }: MoneyTextProps) {
  const text = compact ? formatArsCompact(amount) : formatArs(amount);
  return (
    <span
      title={tr(compact ? formatArs(amount) : undefined)}
      className={cn(
        "tabular whitespace-nowrap",
        signed && amount > 0 && "text-emerald-700",
        signed && amount < 0 && "text-red-700",
        className,
      )}
    >
      {tr(signed && amount > 0 ? "+" : "")}
      {tr(text)}
    </span>
  );
}

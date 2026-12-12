import Link from "next/link";
import { AiSparkle, IolyLogo } from "./IolyLogo";

/** `compact`: oculta el subtítulo en pantallas chicas (barra superior mobile). */
export function Brand({ onClick, compact = false }: { onClick?: () => void; compact?: boolean }) {
  return (
    <Link href="/" onClick={onClick} className="flex items-center gap-3">
      <IolyLogo className="h-7 w-auto" />
      <span className="h-7 w-px bg-white/15" aria-hidden />
      <span className="leading-tight">
        <span className="flex items-center gap-1">
          <span className="text-silver-gradient text-sm font-semibold tracking-wide">
            Tesorer<span className="text-iol [-webkit-text-fill-color:currentColor]">IA</span>
          </span>
          <AiSparkle className="size-[18px] text-iol" />
        </span>
        <span className={compact ? "hidden text-[10px] uppercase tracking-[0.18em] text-silver sm:block" : "block text-[10px] uppercase tracking-[0.18em] text-silver"}>
          Premium · Empresas
        </span>
      </span>
    </Link>
  );
}

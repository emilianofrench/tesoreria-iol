"use client";

import Link from "next/link";
import { TesorerIALogo } from "./IolyLogo";
import { tr } from "@/lib/i18n";

/** `compact`: oculta el subtítulo en pantallas chicas (barra superior mobile). */
export function Brand({ onClick, compact = false }: { onClick?: () => void; compact?: boolean }) {
  return (
    <Link href="/" onClick={onClick} className="flex items-center gap-3">
      <TesorerIALogo className="text-[26px]" />
      <span className={compact ? "hidden h-7 w-px bg-white/15 sm:block" : "h-7 w-px bg-white/15"} aria-hidden />
      <span className={compact ? "hidden text-[10px] uppercase leading-tight tracking-[0.18em] text-silver sm:block" : "block text-[10px] uppercase leading-tight tracking-[0.18em] text-silver"}>
        Premium
        <br />
        {tr("Empresas")}
      </span>
    </Link>
  );
}

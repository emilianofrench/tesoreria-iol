import Link from "next/link";

/** `compact`: oculta el subtítulo en pantallas chicas (barra superior mobile). */
export function Brand({ onClick, compact = false }: { onClick?: () => void; compact?: boolean }) {
  return (
    <Link href="/" onClick={onClick} className="flex items-center gap-2.5">
      <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">
        T
      </span>
      <span className="leading-tight text-white">
        <span className="block text-sm font-semibold">Tesorero IOL</span>
        <span className={compact ? "hidden text-[11px] text-white/60 sm:block" : "block text-[11px] text-white/60"}>Tesorería con IA para PyMEs</span>
      </span>
    </Link>
  );
}

/**
 * Isotipo "ioly": misma lógica que el de IOL (i con punto lila, o como anillo con un cuarto lila, l como barra),
 * más una "y". `tone="light"` para fondos oscuros (trazos blancos), `"dark"` para fondos claros.
 */
export function IolyLogo({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const ink = tone === "light" ? "#ffffff" : "#1e0069";
  const accent = "#9696ff";
  return (
    <svg viewBox="0 0 150 64" className={className} role="img" aria-label="ioly">
      <defs>
        <linearGradient id="ioly-q" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b4b4ff" />
          <stop offset="1" stopColor="#6c5ce7" />
        </linearGradient>
      </defs>
      {/* i */}
      <circle cx="9" cy="10" r="8" fill={accent} />
      <rect x="2" y="24" width="14" height="38" rx="7" fill={ink} />
      {/* o: anillo con el cuarto superior izquierdo lila */}
      <circle cx="47" cy="43" r="14" fill="none" stroke={ink} strokeWidth="10" />
      <path d="M33 43 A14 14 0 0 1 47 29" fill="none" stroke="url(#ioly-q)" strokeWidth="10" />
      {/* l */}
      <rect x="70" y="2" width="14" height="60" rx="7" fill={ink} />
      {/* y */}
      <path d="M96 24 L111 46" stroke={ink} strokeWidth="12" strokeLinecap="round" />
      <path d="M128 24 L104 62" stroke={ink} strokeWidth="12" strokeLinecap="round" />
      <circle cx="128" cy="24" r="6" fill={accent} />
    </svg>
  );
}

/** Destello de IA (estrella de 4 puntas con una chica al lado). */
export function AiSparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M10 2c.5 4.2 2.8 6.5 7 7-4.2.5-6.5 2.8-7 7-.5-4.2-2.8-6.5-7-7 4.2-.5 6.5-2.8 7-7Z" />
      <path d="M19 13c.25 2 1.25 3 3 3.25-1.75.25-2.75 1.25-3 3.25-.25-2-1.25-3-3-3.25 1.75-.25 2.75-1.25 3-3.25Z" opacity=".8" />
    </svg>
  );
}

/**
 * Logotipo "tesorerIA" con la estética del isotipo: letras redondeadas y gruesas, la "o" como anillo con
 * un cuarto lila, y "IA" en lila con el destello.
 */
export function TesorerIALogo({ tone = "light", className, sparkle = true }: { tone?: "light" | "dark"; className?: string; sparkle?: boolean }) {
  const ink = tone === "light" ? "text-white" : "text-[#1e0069]";
  return (
    <span className={`inline-flex items-center font-extrabold lowercase leading-none tracking-[-0.04em] ${ink} ${className ?? ""}`} aria-label="TesorerIA">
      <span aria-hidden>tes</span>
      <svg viewBox="0 0 32 32" className="mx-[0.02em] h-[0.72em] w-[0.72em] translate-y-[0.06em]" aria-hidden>
        <defs>
          <linearGradient id="tia-q" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#b4b4ff" />
            <stop offset="1" stopColor="#6c5ce7" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="11.5" fill="none" stroke="currentColor" strokeWidth="7" />
        <path d="M4.5 16 A11.5 11.5 0 0 1 16 4.5" fill="none" stroke="url(#tia-q)" strokeWidth="7" />
      </svg>
      <span aria-hidden>rer</span>
      <span aria-hidden className="ml-[0.03em] bg-gradient-to-br from-[#b4b4ff] to-[#6c5ce7] bg-clip-text uppercase text-transparent">IA</span>
      {sparkle && <AiSparkle className="ml-[0.08em] h-[0.6em] w-[0.6em] -translate-y-[0.35em] text-iol" />}
    </span>
  );
}

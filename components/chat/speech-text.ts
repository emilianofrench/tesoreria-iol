/** Pasa el markdown de un mensaje a texto para leer en voz alta: sin símbolos y con los montos en palabras. */
export function forSpeech(markdown: string, lang: "es" | "en" = "es"): string {
  const w = lang === "en" ? { m: "million pesos", k: "thousand pesos", p: "pesos", pct: "percent" } : { m: "millones de pesos", k: "mil pesos", p: "pesos", pct: "por ciento" };
  return markdown
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/[*_`#]/g, "")
    .replace(/(?:AR)?\$\s*([\d.,]*\d)\s*M\b/g, (_, n: string) => `${n} ${w.m}`)
    .replace(/(?:AR)?\$\s*([\d.,]*\d)\s*K\b/g, (_, n: string) => `${n} ${w.k}`)
    .replace(/(?:AR)?\$\s*([\d.,]*\d)/g, (_, n: string) => `${n} ${w.p}`)
    .replace(/\s*%/g, ` ${w.pct}`)
    .replace(/\n+/g, ". ")
    .replace(/([.:!?])\s*\./g, "$1")
    .trim();
}

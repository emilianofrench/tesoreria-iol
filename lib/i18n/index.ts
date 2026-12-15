import { createTranslator } from "./translate";

export type Lang = "es" | "en";

/**
 * Idioma de la interfaz. Se guarda en la cookie `lang` (la lee también el servidor para Claude).
 * El HTML sale siempre en español; LangRoot cambia el idioma al montar y vuelve a dibujar la página.
 */
let lang: Lang = "es";
let translator: ReturnType<typeof createTranslator> | null = null;
const listeners = new Set<() => void>();
let markReady: () => void = () => {};
/** Se resuelve cuando ya se sabe el idioma (y está cargado el diccionario). */
export const langReady = new Promise<void>((r) => (markReady = r));

export const getLang = (): Lang => lang;
export const isEnglish = (): boolean => lang === "en";

export function subscribeLang(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const savedLang = (): Lang => (/(?:^|;\s*)lang=en\b/.test(document.cookie) ? "en" : "es");

export async function setLang(next: Lang): Promise<void> {
  if (next === "en" && !translator) translator = createTranslator((await import("./en")).en);
  document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = next === "en" ? "en" : "es-AR";
  if (lang !== next) {
    lang = next;
    listeners.forEach((fn) => fn());
  }
  document.documentElement.classList.remove("lang-wait");
  markReady();
}

/** Traduce un texto si la interfaz está en inglés. Lo que no es texto vuelve igual. */
export function tr<T>(value: T): T {
  return (lang === "en" && translator && typeof value === "string" ? translator.translate(value) : value) as T;
}

/** Plantilla traducible: tx`Faltan ${monto}` busca "Faltan {0}" en el diccionario. */
export function tx(parts: TemplateStringsArray, ...args: unknown[]): string {
  const values = args.map(String);
  if (lang === "en" && translator) return translator.render(parts.reduce((k, p, i) => `${k}{${i - 1}}${p}`), values);
  return parts.reduce((s, p, i) => s + values[i - 1] + p);
}

/**
 * Traducción por texto: el español del código es la clave y el diccionario (en.ts) tiene la versión en inglés.
 * Los textos con datos usan {0}, {1}…: sirven para los armados en pantalla (`render`) y también para los que
 * llegan ya armados del servidor (`translate` los reconoce por su forma). Puro: no sabe del navegador.
 */
export type Dictionary = Record<string, string>;

interface Pattern {
  re: RegExp;
  en: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fill = (text: string, args: string[]) => text.replace(/\{(\d)\}/g, (_, i: string) => args[Number(i)] ?? "");

/** Pasa a formato inglés lo que el servidor manda en formato argentino: "$ 1.234,5" → "AR$ 1,234.5" y "18/12" → "Dec 18". */
export function localize(s: string): string {
  return s
    .replace(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?![\d/])/g, (all, d: string, m: string, y?: string) =>
      Number(m) >= 1 && Number(m) <= 12 ? `${MONTHS[Number(m) - 1]} ${Number(d)}${y ? `, ${y}` : ""}` : all)
    .replace(/\d{1,3}(?:\.\d{3})+(?!\d)/g, (n) => n.replace(/\./g, ","))
    .replace(/(\d),(\d{1,2})(?!\d)/g, "$1.$2")
    .replace(/(?<!R|S|US)\$\s*(?=\d)/g, "AR$ ")
    .replace(/(\d) %/g, "$1%");
}

export function createTranslator(dict: Dictionary) {
  const cache = new Map<string, string>();
  const patterns: Pattern[] = Object.entries(dict)
    .filter(([k]) => /\{\d\}/.test(k))
    .sort(([a], [b]) => b.replace(/\{\d\}/g, "").length - a.replace(/\{\d\}/g, "").length)
    .map(([k, en]) => {
      // Con poco texto fijo ("{0} días") el dato tiene que ser una sola palabra; si no, engancharía cualquier frase.
      // "Pagar {0}: {1}" es corto pero no se confunde: empieza con el verbo y tiene los dos puntos.
      const loose = k.replace(/\{\d\}/g, "").length >= 14 || /^\p{L}{4,} \{0\}: \{1\}$/u.test(k);
      return { re: new RegExp(`^${escape(k).replace(/\\\{\d\\\}/g, loose ? "([\\s\\S]*)" : "((?:AR)?\\$?\\s?[\\d.,]+(?:\\s?[MK%])?)")}$`), en };
    });

  const lookup = (core: string): string | null => {
    const exact = dict[core];
    if (exact !== undefined) return exact;
    for (const p of patterns) {
      const m = p.re.exec(core);
      // Si un dato se tragó el final de una oración, son varias pegadas: las separa `translate`.
      if (m && !m.slice(1).some((a) => /[.!?]\s+\p{Lu}/u.test(a))) return fill(p.en, m.slice(1).map((a) => localize(translate(a))));
    }
    return null;
  };

  function translate(text: string): string {
    const core = text.trim();
    if (!core || !/\p{L}/u.test(core)) return text;
    const hit = cache.get(text);
    if (hit !== undefined) return hit;
    const at = text.indexOf(core);
    const wrap = (s: string) => text.slice(0, at) + s + text.slice(at + core.length);
    let out: string;
    const found = lookup(core);
    if (found !== null) out = wrap(found);
    else {
      // Varias líneas u oraciones pegadas (advertencias, explicaciones): se prueba de a una.
      const parts = core.includes("\n") ? core.split(/(\n+)/) : core.split(/((?<=[.!?:]\*{0,2})\s+(?=[\p{Lu}¡¿*]))/u);
      const quoted = /^(?:> |- )/.exec(core);
      const list = core.split(/(, | · )/);
      // "Sueldos ($ 5.000)" o "Sueldos: $ 5.000": el nombre es conocido y el resto son datos.
      const named = /^(.+?)( \((?:AR)?\$?[^()]*\)|: (?:AR)?\$.*)$/.exec(core);
      if (list.length > 1 && list.every((p, i) => i % 2 === 1 || dict[p] !== undefined)) out = wrap(list.map((p) => dict[p] ?? p).join(""));
      else if (named && dict[named[1]] !== undefined) out = wrap(dict[named[1]] + localize(named[2]));
      else if (parts.length > 1) out = wrap(parts.map(translate).join(""));
      else if (quoted) out = wrap(quoted[0] + translate(core.slice(quoted[0].length)));
      else out = text;
    }
    if (cache.size > 2000) cache.clear();
    cache.set(text, out);
    return out;
  }

  /** Texto armado en el código: `key` con {0}… y los datos aparte (que también se traducen). */
  function render(key: string, args: string[]): string {
    const core = key.trim();
    const en = dict[core];
    if (en === undefined) return translate(fill(key, args));
    const at = key.indexOf(core);
    return key.slice(0, at) + fill(en, args.map(translate)) + key.slice(at + core.length);
  }

  return { translate, render };
}

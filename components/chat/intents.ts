/**
 * Interpretación local del texto libre del chat (sin LLM): sirve cuando no hay ANTHROPIC_API_KEY.
 * Solo decide QUÉ mostrar; los números los calcula siempre el back.
 */
import type { IsoDate } from "@/lib/contracts";
import type { ScenarioChange } from "@/lib/contracts";
import { detectIntentEn } from "./intents-en";
import { readScenario } from "./scenario-text";
import { readPayment, wantsToAddPayment, type PaymentDraft } from "./payment-text";

export type Intent =
  | { kind: "guardian"; amount?: number; date?: IsoDate }
  | { kind: "late"; delayDays?: number }
  | { kind: "summary" }
  | { kind: "ladder" }
  | { kind: "operations" }
  | { kind: "bonds" }
  | { kind: "projection" }
  | { kind: "explain" }
  | { kind: "analysis" }
  | { kind: "policy" }
  | { kind: "help" }
  | { kind: "demo" }
  | { kind: "tour" }
  | { kind: "pdf" }
  | { kind: "scenario"; change: Partial<ScenarioChange> }
  | { kind: "ics" }
  | { kind: "payments"; draft?: PaymentDraft }
  | { kind: "reset" }
  | { kind: "unknown" };

const WEEKDAYS = ["domingo|sunday", "lunes|monday", "martes|tuesday", "miercoles|wednesday", "jueves|thursday", "viernes|friday", "sabado|saturday"];

export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function iso(d: Date): IsoDate {
  return d.toISOString().slice(0, 10);
}

function fromIso(today: IsoDate): Date {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** Fecha mencionada en el texto, relativa a `today` (AAAA-MM-DD en Buenos Aires). */
export function parseDate(text: string, today: IsoDate): IsoDate | undefined {
  const t = norm(text);
  const base = fromIso(today);
  const dm = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(t);
  if (dm) {
    const day = Number(dm[1]);
    const month = Number(dm[2]);
    let year = dm[3] ? Number(dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : base.getUTCFullYear();
    if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
    let d = new Date(Date.UTC(year, month - 1, day, 12));
    if (!dm[3] && d < base) d = new Date(Date.UTC(++year, month - 1, day, 12));
    return iso(d);
  }
  const add = (n: number) => {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + n);
    return iso(d);
  };
  if (/pasado manana|day after tomorrow/.test(t)) return add(2);
  if (/\b(manana|tomorrow)\b/.test(t)) return add(1);
  if (/\b(hoy|today)\b/.test(t)) return add(0);
  for (let i = 0; i < 7; i++) {
    if (new RegExp(`\\b(?:${WEEKDAYS[i]})\\b`).test(t)) {
      let diff = (i - base.getUTCDay() + 7) % 7;
      if (diff === 0) diff = 7;
      return add(diff);
    }
  }
  return undefined;
}

/** "1.500.000", "1,500,000", "1,5" o "1.5": los grupos de tres son miles; si no, es el decimal. */
function toNumber(raw: string): number {
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw) && !/^\d{1,3},\d{3}$/.test(raw)) return Number(raw.replace(/,/g, ""));
  if (/^\d{1,3},\d{3}$/.test(raw)) return Number(raw.replace(",", ""));
  if (/^\d+\.\d{1,2}$/.test(raw)) return Number(raw);
  return Number(raw.replace(/\./g, "").replace(",", "."));
}

/** Monto en pesos: "$5 M", "5 millones", "1,5M", "$ 8.000.000", "500 mil". */
export function parseAmount(text: string): number | undefined {
  const t = norm(text).replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, " ");
  const re = /\$?\s*(\d+(?:[.,]\d+)*)\s*(millones|millions?|millon|mill|palos|thousand|m|mil|k)?\b/g;
  let best: number | undefined;
  for (const m of t.matchAll(re)) {
    const raw = m[1];
    const suffix = m[2];
    let value: number;
    const n = toNumber(raw);
    if (suffix && /^(millones|millions?|millon|mill|palos|m)$/.test(suffix)) value = n * 1_000_000;
    else if (suffix) value = n * 1_000;
    else value = n;
    if (!Number.isFinite(value)) continue;
    const hasSignal = Boolean(suffix) || /[.,]\d{3}/.test(raw) || m[0].includes("$") || value >= 10_000;
    if (hasSignal && (best === undefined || value > best)) best = Math.round(value);
  }
  return best;
}

/** "10 días", "2 semanas", "una quincena", "un mes" → días corridos de atraso. */
export function parseDelay(t: string): number | undefined {
  const n = (s: string) => (/^\d+$/.test(s) ? Number(s) : ({ un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, a: 1, one: 1, two: 2, three: 3, four: 4 } as Record<string, number>)[s]);
  const m = t.match(/(\d+|\b(?:una|un|dos|tres|cuatro|one|two|three|four|a))\s*(dias?|days?|semanas?|weeks?|quincenas?|mes(?:es)?|months?)\b/);
  if (m) {
    const k = n(m[1]) ?? 1;
    const unit = /^da|^di/.test(m[2]) ? 1 : /^semana|^week/.test(m[2]) ? 7 : m[2].startsWith("quincena") ? 15 : 30;
    return Math.min(90, k * unit);
  }
  if (/quincena/.test(t)) return 15;
  if (/\bmes\b/.test(t)) return 30;
  if (/semana/.test(t)) return 7;
  return undefined;
}

export function detectIntent(text: string, today: IsoDate): Intent {
  const english = detectIntentEn(text, today);
  if (english) return english;
  const t = norm(text);
  if (/empezar de cero|desde cero|reinici|borr(a|ar) todo|resetea/.test(t)) return { kind: "reset" };
  if (/google calendar|outlook|\bics\b|\b(mi|la|una) agenda\b|recordatorio|\b(llev|export|descarg|pas|baj|agreg|sum|sincroniz)\w* .*\b(calendario|vencimientos)\b/.test(t)) return { kind: "ics" };
  if (/\bpdf\b|imprimi|exporta|descarga\w* (el|mi) plan/.test(t)) return { kind: "pdf" };
  if (/recorrido|presentaci|\btour\b|mostrame todo/.test(t)) return { kind: "tour" };
  if (/\bdemo\b|ejemplo/.test(t)) return { kind: "demo" };
  if (!/imprevist/.test(t)) {
    if (wantsToAddPayment(text)) return { kind: "payments", draft: readPayment(text, today) };
    if (/\b(edit|modific|cambi|corrig|corregi|borr|elimin|sac|carg)\w* (los |las |mis |mi |un |una |el |la )?(pagos?|gastos?|cobranzas?|calendario)\b/.test(t)) return { kind: "payments" };
  }
  if (/(pag|cobr)\w*\b.{0,25}\btarde|cobranza atrasad|se atras|atras\w* (el|la|un|una|los) (pago|cobr|client)|no me paga|me deja\w* de pagar|demora\w* (el|la|un) (pago|cobr)/.test(t)) {
    return { kind: "late", delayDays: parseDelay(t) };
  }
  const change = readScenario(text);
  if (change) return { kind: "scenario", change };
  if (/imprevist|tengo que pagar|hay que pagar|\bpagar\b|\bpago\b|me alcanza|si .*pag/.test(t)) {
    return { kind: "guardian", amount: parseAmount(text), date: parseDate(text, today) };
  }
  if (/escalera|gantt|vencimiento/.test(t)) return { kind: "ladder" };
  if (/operar|operacion|ejecut|confirm|caucion de hoy|que hago hoy/.test(t)) return { kind: "operations" };
  if (/letra|lecap|boncap|bono/.test(t)) return { kind: "bonds" };
  if (/proyec|rendimiento|cuanto (voy a )?gan|ganancia|rinde/.test(t)) return { kind: "projection" };
  if (/explic|por que|porque|razon/.test(t)) return { kind: "explain" };
  if (/analisis|saldo diario|flujo/.test(t)) return { kind: "analysis" };
  if (/politica|colchon|tope|configur/.test(t)) return { kind: "policy" };
  if (/cubiert|como estoy|resumen|plan|cuanta plata|cuantos dias|caucion/.test(t)) return { kind: "summary" };
  if (/hola|ayuda|que haces|quien sos|buen dia|buenas/.test(t)) return { kind: "help" };
  return { kind: "unknown" };
}

/** Hoy en Buenos Aires (AAAA-MM-DD). Llamar solo desde handlers o efectos, no en el render. */
export function todayBA(): IsoDate {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
}

/** Próximo día de semana después de `today` (los feriados los corre el back). */
export function nextWeekday(today: IsoDate): IsoDate {
  const d = fromIso(today);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return iso(d);
}

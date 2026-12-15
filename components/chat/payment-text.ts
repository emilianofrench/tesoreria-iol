/**
 * Lee un pago escrito en lenguaje común ("agregá alquiler, 2 millones, todos los 5") sin LLM.
 * Devuelve un borrador: lo que no se entiende queda vacío y lo completa el usuario antes de guardar.
 */
import type { CalendarRowInput, FlowType, IsoDate, Recurrence } from "@/lib/contracts";
import { addDays, isValidIsoDate } from "@/lib/engine/businessDays";
import { norm, parseAmount, parseDate } from "./intents";

/** Vacíos: fecha "", concepto "" y monto 0. */
export type PaymentDraft = CalendarRowInput;

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const VERB = /^\s*(?:por favor,?\s+)?(?:(?:quiero|necesito|podes|me)\s+)*(?:agreg|anot|agend|registr|sum|carg|anad)(?:a|ar|ame|arme|ale|o|as|i|ir|ime)\b/;
const NOUN = /\b(pagos?|gastos?|egresos?|ingresos?|cobros?|cobranzas?)\b/;
/** Un día suelto ("5") y no un monto ("5 millones", "5.000", "5/1"). */
const DAY = String.raw`(\d{1,2})(?![.,/]?\d)(?!\s*(?:millones|millon|mill|palos|mil|dias?|k|m|%)(?![a-z]))`;
const AMOUNT = /(?:\$\s*\d+(?:[.,]\d+)*(?:\s*(?:millones|millon|mill|palos|mil|m|k)\b)?|\b\d+(?:[.,]\d+)*\s*(?:millones|millon|mill|palos|mil|m|k)\b|\b\d{1,3}(?:\.\d{3})+\b|\b\d{5,}\b)(?:\s+(?:de\s+)?pesos)?/;

/** ¿El texto pide sumar un pago? Exige un monto o una palabra como "pago" para no pisar otras consultas. */
export function wantsToAddPayment(text: string): boolean {
  const t = norm(text);
  return VERB.test(t) && (NOUN.test(t) || AMOUNT.test(t));
}

/** Próxima fecha (hoy incluido) que cae en ese día del mes. */
function nextDayOfMonth(day: number, today: IsoDate): IsoDate | "" {
  if (day < 1 || day > 31) return "";
  for (let i = 0, d = today; i < 62; i++, d = addDays(d, 1)) if (Number(d.slice(8)) === day) return d;
  return "";
}

const FILLER = "un|una|unos|unas|el|la|los|las|lo|de|del|por|para|que|y|a|en|con|desde|hasta|pagos?|gastos?|egresos?|ingresos?|cobros?|cobranzas?|nuevo|nueva|tengo|hay|pagar|cobrar|fecha|dia|monto|concepto|partir|proximo|es|son|se|paga";

export function readPayment(text: string, today: IsoDate): PaymentDraft {
  // `flat` (sin acentos) y `kept` (original) van alineados: lo que se entiende en una se borra en las dos.
  let kept = text.normalize("NFC");
  let flat = norm(kept);
  if (flat.length !== kept.length) kept = flat;
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(flat);
    if (m) {
      const blank = (s: string) => s.slice(0, m.index) + " ".repeat(m[0].length) + s.slice(m.index + m[0].length);
      flat = blank(flat);
      kept = blank(kept);
    }
    return m;
  };

  take(VERB);
  take(/\ba mano\b/);
  const tipo: FlowType = /\b(ingresos?|cobr\w*|ventas?|me pagan?|nos pagan?|entran?)\b/.test(flat) ? "ingreso" : "egreso";

  let recurrencia: Recurrence = "unica";
  let fecha: IsoDate | "" = "";
  if (take(/\b(?:cada (?:quincena|15 dias|quince dias)|todas las quincenas|quincenal(?:es|mente)?)\b/)) recurrencia = "quincenal";
  else {
    const day =
      take(new RegExp(String.raw`\b(?:el|los)(?: dias?)? ${DAY} de (?:cada mes|todos los meses)\b`)) ??
      take(new RegExp(String.raw`\b(?:todos los|los|cada)(?: dias?)? ${DAY}(?! de (?!cada|todos))`));
    if (day) {
      recurrencia = "mensual";
      fecha = nextDayOfMonth(Number(day[1]), today);
    }
    if (take(/\b(?:todos los meses|cada mes|cada 30 dias|por mes|al mes|mensual(?:es|mente)?)\b/)) recurrencia = "mensual";
  }

  if (!fecha) {
    const iso = take(/\b\d{4}-\d{2}-\d{2}\b/);
    const named = iso ? null : take(new RegExp(String.raw`\b(\d{1,2}) de (${MONTHS.join("|")}|setiembre)(?: (?:de |del )?(\d{4}))?\b`));
    if (iso) fecha = isValidIsoDate(iso[0]) ? iso[0] : "";
    else if (named) {
      const month = named[2] === "setiembre" ? 9 : MONTHS.indexOf(named[2]) + 1;
      fecha = parseDate(`${named[1]}/${month}${named[3] ? `/${named[3]}` : ""}`, today) ?? "";
    } else {
      const m =
        take(/\b\d{1,2}\/\d{1,2}(?:\/(?:\d{4}|\d{2}))?\b/) ??
        take(/\b(?:pasado manana|manana|hoy|(?:proximo )?(?:domingo|lunes|martes|miercoles|jueves|viernes|sabado))\b/);
      if (m) fecha = parseDate(m[0], today) ?? "";
      else {
        const day = take(new RegExp(String.raw`\b(?:el|dia|al)(?: dia)? ${DAY}`));
        if (day) fecha = nextDayOfMonth(Number(day[1]), today);
      }
    }
  }

  const amount = take(AMOUNT);
  const monto = amount ? (parseAmount(amount[0].replace(/\s+(?:de\s+)?pesos$/, "")) ?? 0) : 0;

  const words = kept.replace(/[,;:.$¿?¡!()"]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const isFiller = (w: string | undefined) => w !== undefined && new RegExp(`^(?:${FILLER})$`).test(norm(w));
  while (isFiller(words[0])) words.shift();
  // Una letra suelta al final es un nombre ("cliente A"), no la preposición.
  while (isFiller(words.at(-1)) && !/^[A-Z]$/.test(words.at(-1)!)) words.pop();
  const concept = words.join(" ").slice(0, 80);
  return { fecha, concepto: concept.charAt(0).toUpperCase() + concept.slice(1), monto, tipo, recurrencia };
}

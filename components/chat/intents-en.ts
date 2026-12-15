import type { FlowType, IsoDate, Recurrence } from "@/lib/contracts";
import { addDays } from "@/lib/engine/businessDays";
import { norm, parseAmount, parseDate, parseDelay, type Intent } from "./intents";
import type { PaymentDraft } from "./payment-text";
import { readScenario } from "./scenario-text";

/** Palabras que solo aparecen en una pregunta en inglés. */
const ENGLISH = /\b(the|what|how|my|you|if|show|add|explain|pay|pays|paid|please|start|am|with|today|tomorrow|compare|help|hello|hi|summary|export|download)\b/;

const VERB = /^\s*(?:please\s+)?(?:(?:i (?:want|need|would like) to|can you)\s+)?(?:add|record|register|note|enter)\b/;
const AMOUNT = /(?:\$\s*\d+(?:[.,]\d+)*(?:\s*(?:millions?|thousand|m|k)\b)?|\b\d+(?:[.,]\d+)*\s*(?:millions?|thousand|m|k)\b|\b\d{1,3}(?:,\d{3})+\b|\b\d{5,}\b)(?:\s+(?:of\s+)?pesos)?/;

/** "add rent, 2 million, every month" → borrador. Lo que no se entiende queda vacío. */
export function readPaymentEn(text: string, today: IsoDate): PaymentDraft {
  let left = text;
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = new RegExp(re.source, "i").exec(left);
    if (m) left = `${left.slice(0, m.index)} ${left.slice(m.index + m[0].length)}`;
    return m;
  };
  take(VERB);
  const tipo: FlowType = /\b(income|collection|collect|sales?|pays? (?:me|us)|receive)\b/i.test(left) ? "ingreso" : "egreso";
  let recurrencia: Recurrence = "unica";
  if (take(/\b(?:every (?:15 days|two weeks|other week)|biweekly|fortnightly)\b/)) recurrencia = "quincenal";
  else if (take(/\b(?:every month|each month|per month|a month|monthly)\b/)) recurrencia = "mensual";
  const monthly = take(/\bevery (\d{1,2})(?:st|nd|rd|th)\b/);
  if (monthly) recurrencia = "mensual";
  const day = monthly ?? take(/\b(?:on )?the (\d{1,2})(?:st|nd|rd|th)(?: of (?:every|each) month)?\b/);
  let fecha: IsoDate | "" = "";
  if (day) for (let i = 0, d = today; i < 62 && !fecha; i++, d = addDays(d, 1)) if (Number(d.slice(8)) === Number(day[1])) fecha = d;
  if (!fecha) {
    const when = take(/\b(?:on |next )?(?:day after tomorrow|tomorrow|today|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/);
    if (when) fecha = parseDate(when[0], today) ?? "";
  }
  const amount = take(AMOUNT);
  const words = left.replace(/[,;:.$?!()"]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const filler = /^(?:a|an|the|for|of|to|on|and|payment|expense|income|new|is|it's|from|due)$/i;
  while (words.length && filler.test(words[0])) words.shift();
  while (words.length && filler.test(words[words.length - 1]) && !/^[A-Z]$/.test(words[words.length - 1])) words.pop();
  const concept = words.join(" ").slice(0, 80);
  return { fecha, concepto: concept.charAt(0).toUpperCase() + concept.slice(1), monto: amount ? (parseAmount(amount[0].replace(/\s+(?:of\s+)?pesos$/i, "")) ?? 0) : 0, tipo, recurrencia };
}

/** Las mismas intenciones que `detectIntent`, en inglés. null = no parece inglés o no se entendió. */
export function detectIntentEn(text: string, today: IsoDate): Intent | null {
  const t = norm(text);
  if (!ENGLISH.test(t)) return null;
  if (/start over|from scratch|\breset\b|delete everything/.test(t)) return { kind: "reset" };
  if (/google calendar|outlook|\bics\b|\b(add|export|send|sync|download)\b.*\b(due dates|calendar)\b/.test(t)) return { kind: "ics" };
  if (/\bpdf\b|\bprint\b|\b(export|download)\b.*\bplan\b/.test(t)) return { kind: "pdf" };
  if (/\btour\b|show me everything/.test(t)) return { kind: "tour" };
  if (/\bdemo\b|\bsample\b|\bexample\b/.test(t)) return { kind: "demo" };
  if (!/unexpected/.test(t)) {
    if (VERB.test(t) && (AMOUNT.test(t) || /\b(payment|expense|income|collection)\b/.test(t))) return { kind: "payments", draft: readPaymentEn(text, today) };
    if (/\b(edit|change|fix|delete|remove)\b.*\b(payments?|expenses?|collections?|calendar)\b/.test(t)) return { kind: "payments" };
  }
  if (/\b(pay|pays|paid|payment|collection)\b.{0,30}\b(late|delayed)\b|\blate (payment|collection)\b|doesn'?t pay me/.test(t)) return { kind: "late", delayDays: parseDelay(t) };
  const change = readScenario(text);
  if (change) return { kind: "scenario", change };
  if (/unexpected|(have|need|had) to pay|must pay|\bif i pay\b|enough/.test(t)) return { kind: "guardian", amount: parseAmount(text), date: parseDate(text, today) };
  if (/ladder|matur/.test(t)) return { kind: "ladder" };
  if (/\borders?\b|execute|\btrade|what (do|should) i do today/.test(t)) return { kind: "operations" };
  if (/treasury bill|\bbills?\b|\bbonds?\b/.test(t)) return { kind: "bonds" };
  if (/\bearn|\breturns?\b|\byield|projection|\bgain/.test(t)) return { kind: "projection" };
  if (/explain|\bwhy\b/.test(t)) return { kind: "explain" };
  if (/analysis|cash flow|daily balance/.test(t)) return { kind: "analysis" };
  if (/policy|cushion|\blimit\b|settings|set up/.test(t)) return { kind: "policy" };
  if (/how am i|summary|\bplan\b|covered|how many days|how much (money|cash)|\brepos?\b/.test(t)) return { kind: "summary" };
  if (/hello|\bhi\b|help|who are you|what (do|can) you do/.test(t)) return { kind: "help" };
  return null;
}

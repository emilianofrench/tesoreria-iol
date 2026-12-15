import type { ScenarioChange } from "@/lib/contracts";
import { SCENARIO_LIMITS } from "@/lib/engine/scenario";
import { norm } from "./intents";

const DOWN = /\b(menos|baj\w*|ca[ei]\w*|reduc\w*|recort\w*|pierd\w*|perd\w*|less|drop\w*|fall\w*|down|cut\w*|decreas\w*|lower)\b/;
const SALES = /\b(vend\w*|ventas?|ingresos?|factur\w*|cobr\w*|sales|revenue|income|sell)\b/;
const SPEND = /\b(gast\w*|costos?|egresos?|spend\w*|costs?|expenses?)\b/;

const clamp = (n: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, n));

/** "¿y si vendo 20 % menos?" → { sales: -20 }. Devuelve null si el texto no plantea un escenario. */
export function readScenario(text: string): Partial<ScenarioChange> | null {
  const t = norm(text);
  const out: Partial<ScenarioChange> = {};
  // Cada parte ("vendo 20 % menos y gasto 10 % más") se lee por separado.
  for (const part of t.split(/\s+(?:y|and)\s+(?!si\b|if\b)|[,;]/)) {
    const pct = /(\d{1,3})(?:[.,]\d+)?\s*(?:%|por ?ciento|percent)/.exec(part);
    if (pct) {
      const value = (DOWN.test(part) ? -1 : 1) * Number(pct[1]);
      if (SPEND.test(part)) out.spend = clamp(value, SCENARIO_LIMITS.spend);
      else if (SALES.test(part)) out.sales = clamp(value, SCENARIO_LIMITS.sales);
    }
    const days = /(\d{1,3})\s*(?:dias?|days?)/.exec(part);
    if (days && /colchon|cushion|buffer/.test(part) && /\bsi\b|\bcon\b|\bif\b|\bwith\b/.test(t)) out.cushionDays = clamp(Number(days[1]), SCENARIO_LIMITS.cushionDays);
  }
  if (Object.keys(out).length) return out;
  return /\b(escenarios?|scenarios?)\b/.test(t) ? {} : null;
}

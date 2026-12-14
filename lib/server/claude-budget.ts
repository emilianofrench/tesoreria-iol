import "server-only";
import { headers } from "next/headers";
import { costUsd, type Usage } from "@/lib/server/claude-cost";
import { incrementCounter, readCounter } from "@/lib/server/counters";

/**
 * Claude con límites, para la demo pública:
 * - Tope diario de gasto de toda la app (CLAUDE_DAILY_BUDGET_USD, por defecto USD 1).
 * - Tope diario de llamadas por IP (CLAUDE_MAX_CALLS_PER_IP, por defecto 15).
 * El gasto se mide con el `usage` real de cada respuesta y se guarda en usage_counters (micro-dólares por día).
 * Si se pasa un tope, o el contador no responde, no se llama a Claude: se usa la plantilla o la heurística.
 * CLAUDE_PROVIDER=off apaga Claude aunque haya API key.
 */

const num = (name: string, def: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 && process.env[name] !== "" ? v : def;
};
const dailyBudgetUsd = () => num("CLAUDE_DAILY_BUDGET_USD", 1);
const maxCallsPerIp = () => num("CLAUDE_MAX_CALLS_PER_IP", 15);
const day = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
const spendKey = () => `claude:usd:${day()}`;

export function claudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) && process.env.CLAUDE_PROVIDER !== "off";
}

async function clientIp(): Promise<string> {
  try {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "desconocida";
  } catch {
    return "local";
  }
}

export type ClaudeGate = { ok: true } | { ok: false; reason: "off" | "budget" | "ip" | "counter" };

/** ¿Se puede llamar a Claude ahora? Cuenta la llamada contra el límite de la IP. */
export async function claudeGate(): Promise<ClaudeGate> {
  if (!claudeConfigured()) return { ok: false, reason: "off" };
  const spentMicro = await readCounter(spendKey());
  if (spentMicro === null) return { ok: false, reason: "counter" };
  if (spentMicro / 1e6 >= dailyBudgetUsd()) return { ok: false, reason: "budget" };
  const calls = await incrementCounter(`claude:ip:${await clientIp()}:${day()}`);
  if (calls === null) return { ok: false, reason: "counter" };
  if (calls > maxCallsPerIp()) return { ok: false, reason: "ip" };
  return { ok: true };
}

/** Suma al gasto del día lo que costó una respuesta (o varias, en el chat con herramientas). */
export async function recordClaudeUsage(model: string, usages: Usage[]): Promise<number> {
  const usd = usages.reduce((a, u) => a + costUsd(model, u), 0);
  if (usd > 0) await incrementCounter(spendKey(), Math.ceil(usd * 1e6));
  return usd;
}

export const GATE_MESSAGE: Record<Exclude<ClaudeGate, { ok: true }>["reason"], string> = {
  off: "La IA está apagada en esta demo.",
  budget: "Se alcanzó el tope diario de uso de la IA en esta demo.",
  ip: "Llegaste al límite diario de preguntas a la IA en esta demo.",
  counter: "No se pudo verificar el tope de uso de la IA.",
};

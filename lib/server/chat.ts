import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { ChatMessage, ChatResponse, Plan } from "@/lib/contracts";
import { config } from "@/lib/config";
import { getIol } from "@/lib/iol";
import { guard } from "@/lib/engine/guardian";
import { isValidIsoDate } from "@/lib/engine/businessDays";
import { todayBA } from "@/lib/holidays";
import { requestLang } from "@/lib/i18n/server";
import { computeAnalysis } from "./domain";
import { computeBonds } from "./bonds";
import { listOperations } from "./operations";
import { readJson } from "./store";
import { fail } from "./http";
import { GATE_MESSAGE, claudeGate, recordClaudeUsage } from "./claude-budget";

/**
 * "Preguntale a tu tesorero": Claude con herramientas de SOLO LECTURA (allowlist).
 * Ninguna herramienta crea, valida ni ejecuta operaciones; los números salen del motor.
 */
const SYSTEM = `Sos TesorerIA, el tesorero con IA de una empresa argentina. Respondés en castellano rioplatense, claro y breve (máximo 150 palabras salvo que pidan detalle), en markdown simple.
Reglas:
- Todo número (montos, fechas, tasas, plazos) tiene que salir de una herramienta. Nunca calcules ni inventes cifras; si no tenés el dato, decilo o usá una herramienta.
- No podés ejecutar operaciones. Si el usuario quiere operar, decile que lo haga desde la sección Operaciones, donde cada orden se confirma con un clic y un link de IOL.
- Para imprevistos ("¿y si tengo que pagar X el día D?") usá simular_imprevisto.
- Montos en formato $ 1.234.567 y fechas DD/MM.
- Si das una proyección o comparás rendimientos, aclarás que es una estimación, no una garantía. No es asesoramiento financiero.`;

/** El visitante usa la app en inglés: cambia el idioma y el formato, no las reglas. */
const ENGLISH =
  "\nIMPORTANTE: el usuario usa la app en inglés. Respondé siempre en inglés claro, con montos como AR$ 1,234,567 y fechas como Dec 18. Vocabulario: caución = repo, colchón = cushion, FCI = fund, Operaciones = Orders.";

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());
const json = (v: unknown) => JSON.stringify(v);

async function planOrNull(): Promise<Plan | null> {
  return readJson<Plan>("plan");
}

function tools(log: { name: string; input: unknown }[]) {
  const wrap = <I>(name: string, fn: (input: I) => Promise<unknown>) => async (input: I) => {
    log.push({ name, input });
    try {
      return json(await fn(input));
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) });
    }
  };
  return [
    betaZodTool({
      name: "ver_saldo_iol",
      description: "Estado de la conexión con IOL, modo de la cuenta y saldo en pesos por plazo (T0 a T3).",
      inputSchema: z.object({}),
      run: wrap("ver_saldo_iol", async () => getIol().getStatus()),
    }),
    betaZodTool({
      name: "ver_analisis",
      description:
        "Análisis del flujo a 90 días sin invertir: saldo inicial, gasto diario promedio, totales, peor día, faltantes, egresos grandes, próximos movimientos y gasto mensual por categoría.",
      inputSchema: z.object({}),
      run: wrap("ver_analisis", async () => {
        const { analysis: a } = await computeAnalysis();
        return {
          asOf: a.asOf, startingBalance: a.startingBalance, dailyAverageSpend: a.dailyAverageSpend, totals: a.totals,
          minBalance: a.minBalance, shortfalls: a.shortfalls.slice(0, 5), bigOutflows: a.bigOutflows,
          proximosMovimientos: a.events.slice(0, 15).map((e) => ({ fecha: e.businessDate, concepto: e.concept, monto: e.amount, tipo: e.type })),
          categorias: a.categories,
        };
      }),
    }),
    betaZodTool({
      name: "ver_plan",
      description: "Plan de tesorería vigente: días cubiertos, las tres capas, cada sugerencia (instrumento, monto, plazo, vencimiento, TNA, motivo), proyección y advertencias.",
      inputSchema: z.object({}),
      run: wrap("ver_plan", async () => {
        const p = (await planOrNull()) ?? fail("MISSING_DATA", "Todavía no hay plan; hay que armarlo en la sección Plan.");
        return {
          asOf: p.asOf, coveredDays: p.coveredDays, layers: p.layers, warnings: p.warnings, projection: p.projection,
          disclaimer: p.projectionDisclaimer,
          sugerencias: p.suggestions.map(({ id, layer, instrument, amount, startDate, endDate, days, tna, tnaSource, estimatedInterest, reasonText }) =>
            ({ id, layer, instrument, amount, startDate, endDate, days, tna, tnaSource, estimatedInterest, reasonText })),
        };
      }),
    }),
    betaZodTool({
      name: "ver_tasa_caucion",
      description: "Tasa de caución colocadora en pesos de IOL para un plazo en días (TNA decimal, vencimiento y monto mínimo). rate null = mercado cerrado.",
      inputSchema: z.object({ dias: z.number().int().min(1).max(120) }),
      run: wrap("ver_tasa_caucion", async ({ dias }: { dias: number }) => getIol().getCaucionQuote(dias)),
    }),
    betaZodTool({
      name: "simular_imprevisto",
      description:
        "Simula un pago imprevisto (monto en pesos enteros, fecha AAAA-MM-DD) contra el plan: si alcanza, con qué fuentes (efectivo, rescate de FCI), cuándo llega la plata y el costo. No crea ni ejecuta operaciones.",
      inputSchema: z.object({ monto: z.number().int().positive(), fecha: z.string() }),
      run: wrap("simular_imprevisto", async ({ monto, fecha }: { monto: number; fecha: string }) => {
        if (!isValidIsoDate(fecha)) fail("VALIDATION", "Fecha inválida, usá AAAA-MM-DD");
        const plan = (await planOrNull()) ?? fail("MISSING_DATA", "Todavía no hay plan.");
        const { analysis, onboarding, holidays } = await computeAnalysis();
        const fciPosition = plan.suggestions.filter((s) => s.instrument === "fci_mm").reduce((a, s) => a + s.amount, 0);
        const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", hour: "numeric", hour12: false }).format(new Date())) % 24;
        return guard({ plan, analysis, request: { amount: monto, date: fecha }, fciPosition, fciTna: onboarding.policy.fciEstimatedTna, holidays, hourBA: hour });
      }),
    }),
    betaZodTool({
      name: "ver_alternativas_bonos",
      description: "Letras/bonos en pesos a tasa fija (LECAP/BONCAP) que podrían reemplazar cauciones del plan, con simulación de IOL y comparación de ganancia. Solo simulación.",
      inputSchema: z.object({}),
      run: wrap("ver_alternativas_bonos", async () => {
        const b = await computeBonds();
        return { ...b, alternatives: b.alternatives.slice(0, 5).map((a) => ({ ...a, simulation: { ...a.simulation, cashFlows: undefined } })) };
      }),
    }),
    betaZodTool({
      name: "ver_operaciones",
      description: "Operaciones propuestas y su estado (propuesta, esperando confirmación, ejecutada, rechazada, vencida).",
      inputSchema: z.object({}),
      run: wrap("ver_operaciones", async () =>
        (await listOperations()).map(({ id, kind, amount, days, asset, status, source }) => ({ id, kind, amount, days, asset, status, source }))),
    }),
  ];
}

export async function chat(messages: ChatMessage[]): Promise<ChatResponse> {
  // Sin key, con CLAUDE_PROVIDER=off o pasado un tope: MISSING_DATA y el chat sigue con respuestas armadas.
  const gate = await claudeGate();
  if (!gate.ok) return fail("MISSING_DATA", GATE_MESSAGE[gate.reason]);
  const log: { name: string; input: unknown }[] = [];
  let final: Anthropic.Beta.BetaMessage | undefined;
  const usages: Anthropic.Beta.BetaUsage[] = [];
  try {
    const runner = anthropic().beta.messages.toolRunner({
      model: config.claudeModel,
      max_tokens: 4000,
      max_iterations: 6,
      output_config: { effort: "low" },
      system: `${SYSTEM}\nHoy es ${todayBA()}.${(await requestLang()) === "en" ? ENGLISH : ""}`,
      tools: tools(log),
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });
    // Cada vuelta del loop es una respuesta facturada: se suman todas para el tope diario.
    for await (const message of runner) {
      usages.push(message.usage);
      final = message;
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || (err instanceof Error && /api key|apiKey|authentication/i.test(err.message))) {
      return fail("MISSING_DATA", "Falta configurar ANTHROPIC_API_KEY en el servidor para usar el chat.");
    }
    if (err instanceof Anthropic.RateLimitError) return fail("IOL_UNAVAILABLE", "Claude está saturado; probá en unos segundos.");
    // Sin saldo, modelo caído u otro error de la API: el chat sigue con respuestas armadas
    // y el detalle queda solo en el log del servidor.
    if (err instanceof Anthropic.APIError) {
      console.error("[chat] Claude no disponible:", err.status, err.message);
      return fail("MISSING_DATA", "La IA no está disponible en este momento.");
    }
    throw err;
  } finally {
    if (usages.length) await recordClaudeUsage(config.claudeModel, usages);
  }
  if (!final) return fail("MISSING_DATA", "Claude no respondió.");
  if (final.stop_reason === "refusal") {
    return { reply: "No puedo ayudarte con eso. Probá preguntarme por tu plan, tus pagos o tus cauciones.", toolCalls: log, model: final.model };
  }
  const reply = final.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
  return { reply: reply || "No encontré una respuesta. ¿Podés reformular la pregunta?", toolCalls: log, model: final.model };
}

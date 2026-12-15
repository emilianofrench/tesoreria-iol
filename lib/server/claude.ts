import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { CanonicalColumn, ColumnMappingProposal, Plan } from "@/lib/contracts";
import { config } from "@/lib/config";
import { CANONICAL } from "@/lib/engine/flow";
import { normHeader } from "@/lib/engine/calendar";
import { ars, fecha, pct } from "@/lib/engine/format";
import { requestLang } from "@/lib/i18n/server";
import { claudeGate, recordClaudeUsage } from "@/lib/server/claude-budget";

/**
 * Claude solo (1) propone el mapeo de columnas y (2) redacta la explicación del plan.
 * Nunca calcula montos, fechas ni tasas. Si la API falla o se pasa un tope de uso (claude-budget.ts),
 * hay fallback determinístico.
 */
let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

const MappingSchema = z.object({
  columns: z.array(
    z.object({
      source: z.string(),
      target: z.enum(["mes", "ingresos", "sueldos", "proveedores", "impuestos", "alquiler", "otros", "ignorar"]),
      confidence: z.number(),
    }),
  ),
});

/** Heurística de respaldo (sin LLM). */
const HINTS: [RegExp, CanonicalColumn][] = [
  [/mes|periodo|fecha|month/, "mes"],
  [/ingreso|venta|cobr|factur/, "ingresos"],
  [/sueldo|haber|salari|nomina|personal|cargas/, "sueldos"],
  [/proveed|compra|mercader|insumo/, "proveedores"],
  [/impuest|afip|arca|iibb|iva|tasa|ganancia/, "impuestos"],
  [/alquil|renta local|expensa/, "alquiler"],
];
export function heuristicMapping(headers: string[]): ColumnMappingProposal {
  const mapping: Record<string, CanonicalColumn> = {};
  const confidence: Record<string, number> = {};
  for (const h of headers.filter(Boolean)) {
    const n = normHeader(h);
    const hit = HINTS.find(([re]) => re.test(n));
    mapping[h] = hit ? hit[1] : "otros";
    confidence[h] = hit ? 0.6 : 0.3;
  }
  return { sourceColumns: headers.filter(Boolean), mapping, confidence };
}

export async function proposeMapping(headers: string[], sampleRows: unknown[][]): Promise<ColumnMappingProposal> {
  if (!(await claudeGate()).ok) return heuristicMapping(headers);
  try {
    const res = await anthropic().messages.parse({
      model: config.claudeModel,
      max_tokens: 2000,
      output_config: { format: zodOutputFormat(MappingSchema), effort: "low" },
      system:
        "Mapeás columnas de un Excel de flujo de caja mensual de una empresa argentina a columnas canónicas. " +
        `Canónicas: ${CANONICAL.join(", ")}. Exactamente una columna debe ser "mes". Lo que sea ingreso de dinero va a "ingresos". ` +
        'Gastos que no encajan van a "otros". Totales, subtotales o columnas no monetarias van a "ignorar". ' +
        "confidence entre 0 y 1. Devolvé una entrada por cada columna de origen, con el nombre exacto.",
      messages: [{ role: "user", content: JSON.stringify({ columnas: headers, filasDeEjemplo: sampleRows.slice(0, 3) }) }],
    });
    await recordClaudeUsage(res.model, [res.usage]);
    const out = res.parsed_output;
    if (res.stop_reason === "refusal" || !out) return heuristicMapping(headers);
    const fallback = heuristicMapping(headers);
    const mapping: Record<string, CanonicalColumn> = { ...fallback.mapping };
    const confidence: Record<string, number> = { ...fallback.confidence };
    for (const c of out.columns) {
      if (!(c.source in mapping)) continue; // ignorar columnas inventadas
      mapping[c.source] = c.target;
      confidence[c.source] = Math.max(0, Math.min(1, c.confidence));
    }
    return { sourceColumns: headers.filter(Boolean), mapping, confidence };
  } catch (err) {
    console.error("[claude] mapeo:", err instanceof Error ? err.message : err);
    return heuristicMapping(headers);
  }
}

/** Explicación por plantilla (respaldo y base de hechos). */
export function templateExplanation(plan: Plan): string {
  const L = plan.layers;
  const lines = [
    `**Tenés ${plan.coveredDays} días de gastos cubiertos.**`,
    "",
    `- **Liquidez:** ${ars(L.liquidez)} disponibles de inmediato (colchón y pagos de los próximos días).`,
    `- **Reserva:** ${ars(L.reserva)} en ${plan.ladder.filter((s) => s.layer === "reserva").length} cauciones que vencen antes de cada pago grande.`,
    `- **Excedente:** ${ars(L.excedente)} que no necesitás en 90 días.`,
  ];
  for (const s of plan.ladder.slice(0, 4)) {
    lines.push(`- Caución de ${ars(s.amount)} a ${s.days} días (vence ${fecha(s.endDate ?? s.startDate)}, ${s.tna !== null ? pct(s.tna) : "s/d"} TNA).`);
  }
  const base = plan.projection.find((p) => p.months === 12);
  if (base) lines.push("", `Rendimiento estimado a 12 meses: entre ${ars(base.pessimistic)} y ${ars(base.optimistic)} (estimación, no garantía).`);
  if (plan.warnings.length) lines.push("", ...plan.warnings.map((w) => `> ${w}`));
  return lines.join("\n");
}

export async function explainPlan(plan: Plan): Promise<{ explanation: string; model: string }> {
  const facts = templateExplanation(plan);
  if (!(await claudeGate()).ok) return { explanation: facts, model: "plantilla" };
  try {
    const slim = {
      coveredDays: plan.coveredDays, layers: plan.layers, warnings: plan.warnings, projection: plan.projection,
      suggestions: plan.suggestions.map(({ layer, instrument, amount, startDate, endDate, days, tna, tnaSource, reasonText }) => ({
        layer, instrument, amount: ars(amount), startDate, endDate, days, tna: tna === null ? null : pct(tna), tnaSource, reasonText,
      })),
    };
    const res = await anthropic().messages.create({
      model: config.claudeModel,
      max_tokens: 2000,
      output_config: { effort: "low" },
      system:
        "Sos TesorerIA, el tesorero con IA de una empresa argentina y le explicás al dueño, en castellano rioplatense y en menos de 180 palabras, " +
        "el plan de tesorería que calculó el sistema. Usá markdown simple (un título corto y viñetas). " +
        "REGLA ESTRICTA: no inventes ni recalcules números; usá solo los montos, fechas y tasas que vienen en el JSON, tal cual están escritos. " +
        "Explicá por qué cada capa existe (liquidez para no quedarse sin plata, cauciones que vencen antes de cada pago, excedente). " +
        'Mencioná las advertencias si hay. Terminá con: "Esto no es asesoramiento financiero; las proyecciones son estimaciones, no garantías."' +
        ((await requestLang()) === "en" ? " IMPORTANTE: escribí todo en inglés claro, con montos como AR$ 1,234,567 (caución = repo, colchón = cushion, FCI = fund)." : ""),
      messages: [{ role: "user", content: JSON.stringify(slim) }],
    });
    await recordClaudeUsage(res.model, [res.usage]);
    if (res.stop_reason === "refusal") return { explanation: facts, model: "plantilla" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    return text ? { explanation: text, model: res.model } : { explanation: facts, model: "plantilla" };
  } catch (err) {
    console.error("[claude] explicación:", err instanceof Error ? err.message : err);
    return { explanation: facts, model: "plantilla" };
  }
}

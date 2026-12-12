import type { Ars } from "@/lib/contracts";

/** Configuración del servidor. Nunca importar desde componentes de cliente. */
function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`Variable ${name} inválida: ${raw}`);
  return n;
}

export const config = {
  get iolUrl(): string {
    return process.env.IOL_MCP_URL || "https://mcp.invertironline.com";
  },
  get iolToken(): string | undefined {
    return process.env.IOL_MCP_TOKEN || undefined;
  },
  get iolMock(): boolean {
    return process.env.IOL_MOCK === "true";
  },
  /**
   * Tope duro por operación (servidor). En modo simulado no hay plata real en juego,
   * así que el default alcanza para el mínimo de caución de IOL ($100.000).
   */
  get maxOperationArs(): Ars {
    return num("MAX_OPERATION_ARS", this.iolMock ? 150_000 : 50_000);
  },
  /** TNA de referencia (decimal) cuando IOL devuelve rate: null. */
  get fallbackCaucionTna(): number {
    return num("FALLBACK_CAUCION_TNA", 0.25);
  },
  /** Devaluación anual estimada del peso (decimal): pasa a pesos el rendimiento en dólares de acciones y CEDEARs. */
  get expectedDevaluation(): number {
    return num("EXPECTED_DEVALUATION", 0.2);
  },
  get claudeModel(): string {
    return process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
  },
};

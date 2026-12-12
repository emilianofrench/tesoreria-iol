import type { ApiErrorCode } from "@/lib/contracts";

export class IolError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "IolError";
  }
}

/** Convierte cualquier error de transporte/MCP en un IolError con código del contrato. */
export function toIolError(err: unknown): IolError {
  if (err instanceof IolError) return err;
  const message = err instanceof Error ? err.message : String(err);
  if (/\b401\b|unauthori[sz]ed|invalid_token/i.test(message)) {
    return new IolError("IOL_UNAUTHORIZED", "El token de IOL venció o es inválido. Repetí el flujo OAuth.");
  }
  if (/fetch failed|ECONN|ETIMEDOUT|timeout|ENOTFOUND|\b5\d\d\b/i.test(message)) {
    return new IolError("IOL_UNAVAILABLE", "No se pudo contactar al MCP de IOL.", message);
  }
  return new IolError("IOL_REJECTED", message);
}

import "server-only";
import { ZodError } from "zod";
import type { ApiError, ApiErrorCode } from "@/lib/contracts";
import { IolError } from "@/lib/iol/errors";

const STATUS: Record<ApiErrorCode, number> = {
  VALIDATION: 400,
  IOL_UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  OVER_LIMIT: 409,
  BELOW_MINIMUM: 409,
  REQUIRES_DDJJ: 409,
  MISSING_DATA: 422,
  IOL_UNAVAILABLE: 502,
  IOL_REJECTED: 502,
};

export class AppError extends IolError {}

export const fail = (code: ApiErrorCode, message: string, details?: unknown): never => {
  throw new AppError(code, message, details);
};

export function errorResponse(err: unknown): Response {
  let body: ApiError;
  if (err instanceof IolError) {
    body = { error: { code: err.code, message: err.message, details: err.details } };
    if (STATUS[err.code] >= 500) console.error(`[api] ${err.code}: ${err.message} ${String(JSON.stringify(err.details ?? "")).slice(0, 300)}`);
  }
  else if (err instanceof ZodError) {
    body = { error: { code: "VALIDATION", message: "Datos inválidos", details: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`) } };
  } else {
    console.error("[api]", err);
    body = { error: { code: "IOL_UNAVAILABLE", message: err instanceof Error ? err.message : "Error inesperado" } };
  }
  return Response.json(body, { status: STATUS[body.error.code] });
}

/** Envuelve un handler: devuelve JSON o un ApiError con el status correcto. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A): Promise<Response> => {
    try {
      const out = await fn(...args);
      return out instanceof Response ? out : Response.json(out ?? null);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

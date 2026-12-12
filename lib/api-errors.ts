import type { ApiError, ApiErrorCode } from "@/lib/contracts";

/** Códigos del contrato más los que solo pueden pasar en el navegador. */
export type ClientErrorCode = ApiErrorCode | "NETWORK" | "UNKNOWN";

export class ApiClientError extends Error {
  constructor(
    public readonly code: ClientErrorCode,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export function isApiErrorBody(body: unknown): body is ApiError {
  if (typeof body !== "object" || body === null || !("error" in body)) return false;
  const err = (body as { error: unknown }).error;
  return (
    typeof err === "object" &&
    err !== null &&
    typeof (err as { code?: unknown }).code === "string" &&
    typeof (err as { message?: unknown }).message === "string"
  );
}

/** Texto para mostrar al usuario; agrega una pista para los errores que tienen solución conocida. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case "IOL_UNAUTHORIZED":
        return `${err.message} El token de IOL venció: hay que repetir el flujo OAuth.`;
      case "NETWORK":
        return "No se pudo conectar con el servidor. Revisá que la app esté levantada.";
      default:
        return err.message;
    }
  }
  if (err instanceof Error) return err.message;
  return "Ocurrió un error inesperado.";
}

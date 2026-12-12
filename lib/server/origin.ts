import type { NextRequest } from "next/server";

/**
 * Origen público de la app. Detrás de un túnel (cloudflared, ngrok) el servidor ve http://localhost:3000;
 * el dominio real llega en x-forwarded-host / x-forwarded-proto. Se usa para el redirect de OAuth de IOL.
 */
export function publicOrigin(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim();
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return req.nextUrl.origin;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "http" ? "http" : "https";
  return `${proto}://${host}`;
}

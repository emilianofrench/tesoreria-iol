import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { publicOrigin } from "@/lib/server/origin";
import { finishIolLogin } from "@/lib/iol/oauth";

/** GET /api/iol/callback?code&state → guarda la sesión de IOL (cookie cifrada) y vuelve a la app. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const error = p.get("error_description") ?? p.get("error");
  let returnTo = "/";
  try {
    if (error) throw new Error(`IOL no autorizó la conexión: ${error}`);
    const code = p.get("code");
    const state = p.get("state");
    if (!code || !state) throw new Error("IOL no devolvió el código de autorización.");
    returnTo = await finishIolLogin(code, state);
    await audit({ action: "policy", params: { step: "callback" }, response: { ok: true }, reason: "conectado con IOL (OAuth)" }).catch(() => undefined);
    return NextResponse.redirect(new URL(`${returnTo}?iol=conectado`, publicOrigin(req)));
  } catch (err) {
    const message = err instanceof Error ? err.message : "No se pudo completar la conexión con IOL.";
    await audit({ action: "policy", params: { step: "callback" }, response: { error: message }, reason: "conexión con IOL fallida" }).catch(() => undefined);
    return NextResponse.redirect(new URL(`${returnTo}?iol_error=${encodeURIComponent(message)}`, publicOrigin(req)));
  }
}

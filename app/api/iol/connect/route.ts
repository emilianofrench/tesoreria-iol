import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { publicOrigin } from "@/lib/server/origin";
import { beginIolLogin } from "@/lib/iol/oauth";

/** GET /api/iol/connect?returnTo=/ → redirige al login oficial de IOL (OAuth + PKCE). */
export async function GET(req: NextRequest) {
  const returnTo = safeReturn(req.nextUrl.searchParams.get("returnTo"));
  try {
    const url = await beginIolLogin(publicOrigin(req), returnTo);
    return NextResponse.redirect(url);
  } catch (err) {
    const message = err instanceof Error ? err.message : "No se pudo iniciar la conexión con IOL.";
    await audit({ action: "policy", params: { step: "connect" }, response: { error: message }, reason: "conexión con IOL fallida" }).catch(() => undefined);
    return NextResponse.redirect(new URL(`${returnTo}?iol_error=${encodeURIComponent(message)}`, publicOrigin(req)));
  }
}

function safeReturn(v: string | null): string {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

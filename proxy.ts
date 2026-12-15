import { NextResponse, type NextRequest } from "next/server";
import { incrementCounter } from "@/lib/server/counters";

/**
 * 1. Límite de uso: como mucho WRITES_PER_MINUTE escrituras (POST/PUT/DELETE a /api) por IP y por minuto.
 *    Protege el plan gratis de Supabase de bots. Si el contador no responde, deja pasar.
 * 2. Sesión: le da a cada visitante un id (cookie httpOnly) para que su estado no se mezcle con el de otros.
 *    Se agrega también al request en curso, así la primera llamada ya lo ve.
 */
const COOKIE = "tsid";
const VALID = /^[a-z0-9-]{16,64}$/;
const WRITES_PER_MINUTE = 40;

function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "desconocida";
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/") && req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    const minute = Math.floor(Date.now() / 60_000);
    const count = await incrementCounter(`rl:${clientIp(req)}:${minute}`);
    if (count !== null && count > WRITES_PER_MINUTE) {
      return NextResponse.json(
        { error: { code: "OVER_LIMIT", message: "Hiciste muchas operaciones seguidas. Esperá un minuto y probá de nuevo." } },
        { status: 429, headers: { "Retry-After": String(60 - (Math.floor(Date.now() / 1000) % 60)) } },
      );
    }
  }

  const current = req.cookies.get(COOKIE)?.value;
  if (current && VALID.test(current)) return NextResponse.next();

  const sid = crypto.randomUUID();
  const headers = new Headers(req.headers);
  const others = (req.headers.get("cookie") ?? "")
    .split(";")
    .map((c) => c.trim())
    .filter((c) => c && !c.startsWith(`${COOKIE}=`));
  headers.set("cookie", [...others, `${COOKIE}=${sid}`].join("; "));

  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(COOKIE, sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|avatar/|icon.svg|favicon.ico|opengraph-image|calculadora/opengraph-image).*)"],
};

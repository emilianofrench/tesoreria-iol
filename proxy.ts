import { NextResponse, type NextRequest } from "next/server";

/**
 * Le da a cada visitante un id de sesión (cookie httpOnly) para que su estado no se mezcle con el de otros.
 * Se agrega también al request en curso, así la primera llamada ya lo ve.
 */
const COOKIE = "tsid";
const VALID = /^[a-z0-9-]{16,64}$/;

export function proxy(req: NextRequest) {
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
  matcher: ["/((?!_next/static|_next/image|avatar/|icon.svg|favicon.ico|opengraph-image).*)"],
};

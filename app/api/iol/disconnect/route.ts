import { resetIolClient } from "@/lib/iol/client";
import { clearIolSession } from "@/lib/iol/oauth";
import { handle } from "@/lib/server/http";

/** POST /api/iol/disconnect → borra la sesión de IOL de este navegador. */
export const POST = handle(async () => {
  await clearIolSession();
  resetIolClient();
  return { ok: true };
});

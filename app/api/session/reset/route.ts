import { handle } from "@/lib/server/http";
import { clearSession } from "@/lib/server/store";

/** "Empezar de cero": borra el estado del visitante actual (no toca el de otros). */
export const POST = handle(async () => {
  await clearSession();
  return { ok: true };
});

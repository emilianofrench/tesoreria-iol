import { isEventName } from "@/lib/events";
import { incrementCounter } from "@/lib/server/counters";
import { fail, handle } from "@/lib/server/http";

/** Cuenta un evento del embudo de la demo, por día (hora de Buenos Aires). Sin datos personales. */
export const POST = handle(async (req: Request) => {
  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  if (!isEventName(body?.name)) return fail("VALIDATION", "Evento desconocido.");
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  await incrementCounter(`ev:${body.name}:${day}`);
  return { ok: true };
});

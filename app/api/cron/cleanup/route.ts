import { purgeOldCounters } from "@/lib/server/counters";
import { purgeOldSessions } from "@/lib/server/store";

/**
 * Cron diario de Vercel (vercel.json): borra las sesiones sin actividad hace más de 7 días y los
 * contadores de uso de más de 2 días.
 * Vercel manda `Authorization: Bearer $CRON_SECRET`; sin ese secreto no se ejecuta.
 */
export async function GET(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  const sessions = await purgeOldSessions(7);
  await purgeOldCounters(2);
  return Response.json(sessions);
}

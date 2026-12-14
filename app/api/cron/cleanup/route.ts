import { purgeOldSessions } from "@/lib/server/store";

/**
 * Cron diario de Vercel (vercel.json): borra las sesiones sin actividad hace más de 7 días.
 * Vercel manda `Authorization: Bearer $CRON_SECRET`; sin ese secreto no se ejecuta.
 */
export async function GET(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  return Response.json(await purgeOldSessions(7));
}

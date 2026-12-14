import { EVENTS, type EventName } from "@/lib/events";
import { supabaseEnv, supabaseRest } from "@/lib/server/supabase";

/**
 * Embudo de la demo por día: GET /api/stats?token=<STATS_TOKEN>.
 * Devuelve, para cada evento, el total y el detalle por día (lo que guarda usage_counters con clave ev:*).
 */
export async function GET(req: Request): Promise<Response> {
  const token = process.env.STATS_TOKEN;
  if (!token || new URL(req.url).searchParams.get("token") !== token) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  const sb = supabaseEnv();
  if (!sb) return Response.json({ error: "Sin Supabase no hay estadísticas." }, { status: 422 });

  let rows: { key: string; count: number }[];
  try {
    rows = (await supabaseRest(sb, "usage_counters?key=like.ev:*&select=key,count&order=key.asc")) as typeof rows;
  } catch (err) {
    console.error("[stats]", err instanceof Error ? err.message : err);
    return Response.json({ error: "No se pudieron leer los contadores. ¿Corriste supabase/002_counters.sql?" }, { status: 503 });
  }
  const out: Record<string, { label: string; total: number; byDay: Record<string, number> }> = {};
  for (const [name, label] of Object.entries(EVENTS)) out[name] = { label, total: 0, byDay: {} };
  for (const { key, count } of rows) {
    const [, name, day] = key.split(":");
    const e = out[name as EventName];
    if (!e) continue;
    e.total += count;
    e.byDay[day] = count;
  }
  return Response.json(out);
}

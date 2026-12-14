/**
 * Contadores compartidos entre instancias (Supabase: public.increment_counter, ver supabase/002_counters.sql).
 * Sin Supabase (local) se cuenta en memoria. Si la función no existe o Supabase falla, devuelve null:
 * quien llama decide (el límite por IP deja pasar; el tope de Claude no llama al modelo).
 */
import { supabaseEnv, supabaseRest } from "@/lib/server/supabase";

const memory = new Map<string, number>();

export async function incrementCounter(key: string, by = 1): Promise<number | null> {
  const sb = supabaseEnv();
  if (!sb) {
    const next = (memory.get(key) ?? 0) + by;
    memory.set(key, next);
    return next;
  }
  try {
    const out = await supabaseRest(sb, "rpc/increment_counter", { method: "POST", body: { p_key: key, p_by: by } });
    return typeof out === "number" ? out : Number(out);
  } catch (err) {
    console.error("[counters]", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Lee un contador sin sumarle nada (null si no se puede leer). */
export async function readCounter(key: string): Promise<number | null> {
  const sb = supabaseEnv();
  if (!sb) return memory.get(key) ?? 0;
  try {
    const rows = (await supabaseRest(sb, `usage_counters?key=eq.${encodeURIComponent(key)}&select=count`)) as { count: number }[];
    return rows[0]?.count ?? 0;
  } catch (err) {
    console.error("[counters]", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Borra contadores viejos de uso (límite por IP, tope de Claude); los llama el cron diario. */
export async function purgeOldCounters(days = 2): Promise<void> {
  const sb = supabaseEnv();
  if (!sb) return;
  const before = encodeURIComponent(new Date(Date.now() - days * 86_400_000).toISOString());
  // Los eventos del embudo (ev:*) se guardan: son las estadísticas de la demo.
  await supabaseRest(sb, `usage_counters?updated_at=lt.${before}&key=not.like.ev:*`, { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
}

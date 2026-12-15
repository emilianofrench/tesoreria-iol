import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { sessionId } from "@/lib/server/session";
import { supabaseEnv, supabaseRest } from "@/lib/server/supabase";

/**
 * Persistencia del estado de la app.
 * - Con SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY: tabla public.kv_store, una fila por visitante y clave
 *   ("<sesión>:<clave>"), así cada navegador tiene su propia demo (deploy en Vercel).
 * - Sin eso: archivos JSON dentro de data/ (desarrollo local, un solo usuario).
 */
/** STATE_DIR: otra carpeta para el estado (las pruebas de navegador, para no pisar los datos locales). */
const DIR = path.join(process.cwd(), process.env.STATE_DIR || "data");

export const STORE_KEYS = ["onboarding", "calendar", "flow", "flow-pending", "plan", "operations"] as const;
export type StoreKey = (typeof STORE_KEYS)[number];

const rowKey = async (key: StoreKey) => `${await sessionId()}:${key}`;

export async function readJson<T>(key: StoreKey): Promise<T | null> {
  const sb = supabaseEnv();
  if (sb) {
    const k = encodeURIComponent(await rowKey(key));
    const rows = (await supabaseRest(sb, `kv_store?key=eq.${k}&select=value`)) as { value: T }[];
    return rows[0]?.value ?? null;
  }
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, `${key}.json`), "utf8")) as T;
  } catch {
    return null;
  }
}

export async function writeJson<T>(key: StoreKey, value: T): Promise<void> {
  const sb = supabaseEnv();
  if (sb) {
    await supabaseRest(sb, "kv_store?on_conflict=key", {
      method: "POST",
      body: { key: await rowKey(key), value, updated_at: new Date().toISOString() },
      prefer: "resolution=merge-duplicates,return=minimal",
    });
    return;
  }
  await fs.mkdir(DIR, { recursive: true });
  const file = path.join(DIR, `${key}.json`);
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(tmp, file);
}

/** "Empezar de cero": borra todo el estado (y el audit) del visitante actual. */
export async function clearSession(): Promise<void> {
  const sb = supabaseEnv();
  if (sb) {
    const sid = encodeURIComponent(await sessionId());
    await supabaseRest(sb, `kv_store?key=like.${sid}:*`, { method: "DELETE", prefer: "return=minimal" });
    await supabaseRest(sb, `audit_log?entry->>session=eq.${sid}`, { method: "DELETE", prefer: "return=minimal" });
    return;
  }
  await Promise.all(STORE_KEYS.map((k) => fs.rm(path.join(DIR, `${k}.json`), { force: true })));
}

/** Borra las sesiones sin actividad hace más de `days` días (lo llama el cron diario). */
export async function purgeOldSessions(days = 7): Promise<{ purged: boolean }> {
  const sb = supabaseEnv();
  if (!sb) return { purged: false };
  const before = encodeURIComponent(new Date(Date.now() - days * 86_400_000).toISOString());
  await supabaseRest(sb, `kv_store?updated_at=lt.${before}`, { method: "DELETE", prefer: "return=minimal" });
  await supabaseRest(sb, `audit_log?at=lt.${before}`, { method: "DELETE", prefer: "return=minimal" });
  return { purged: true };
}

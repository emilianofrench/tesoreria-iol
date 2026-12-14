import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { supabaseEnv, supabaseRest } from "@/lib/server/supabase";

/**
 * Persistencia del estado de la app.
 * - Con SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY: tabla public.kv_store (deploy en Vercel).
 * - Sin eso: archivos JSON dentro de data/ (desarrollo local).
 */
const DIR = path.join(process.cwd(), "data");

export type StoreKey = "onboarding" | "calendar" | "flow" | "flow-pending" | "plan" | "operations";

export async function readJson<T>(key: StoreKey): Promise<T | null> {
  const sb = supabaseEnv();
  if (sb) {
    const rows = (await supabaseRest(sb, `kv_store?key=eq.${encodeURIComponent(key)}&select=value`)) as { value: T }[];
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
      body: { key, value, updated_at: new Date().toISOString() },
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

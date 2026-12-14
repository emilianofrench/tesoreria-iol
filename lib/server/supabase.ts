/**
 * Cliente mínimo de Supabase (PostgREST con fetch, sin dependencias).
 * Se usa solo en el servidor, con la service role key: nunca llega al navegador.
 * Tablas: supabase/schema.sql.
 */

type SupabaseEnv = { url: string; key: string };

export function supabaseEnv(): SupabaseEnv | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

export async function supabaseRest(
  env: SupabaseEnv,
  pathAndQuery: string,
  init: { method?: "GET" | "POST" | "DELETE"; body?: unknown; prefer?: string } = {},
): Promise<unknown> {
  const res = await fetch(`${env.url}/rest/v1/${pathAndQuery}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: env.key,
      Authorization: `Bearer ${env.key}`,
      "Content-Type": "application/json",
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const text = await res.text();
  return text ? (JSON.parse(text) as unknown) : null;
}

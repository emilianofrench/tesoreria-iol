import fs from "node:fs/promises";
import path from "node:path";
import type { AuditEntry } from "@/lib/contracts";
import { sessionId } from "@/lib/server/session";
import { supabaseEnv, supabaseRest } from "@/lib/server/supabase";

/**
 * Registro de auditoría.
 * - Con SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY: tabla public.audit_log, con la sesión del visitante
 *   dentro de `entry` (cada uno ve solo lo suyo).
 * - Sin eso: data/audit-log.jsonl (desarrollo local).
 */
const FILE = () => path.join(process.cwd(), process.env.STATE_DIR || "data", process.env.AUDIT_FILE || "audit-log.jsonl");
const SECRET_KEYS = /token|authorization|api[_-]?key|secret|password/i;

function redact(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SECRET_KEYS.test(k) ? "[redacted]" : redact(x)]),
    );
  }
  return v;
}

export async function audit(entry: Omit<AuditEntry, "at">): Promise<void> {
  const line: AuditEntry = { at: new Date().toISOString(), ...entry, params: redact(entry.params), response: redact(entry.response) };
  try {
    const sb = supabaseEnv();
    if (sb) {
      await supabaseRest(sb, "audit_log", { method: "POST", body: { at: line.at, entry: { ...line, session: await sessionId() } }, prefer: "return=minimal" });
      return;
    }
    await fs.mkdir(path.dirname(FILE()), { recursive: true });
    await fs.appendFile(FILE(), JSON.stringify(line) + "\n", "utf8");
  } catch (err) {
    console.error("[audit] no se pudo escribir", err instanceof Error ? err.message : err);
  }
}

export async function readAudit(limit = 50): Promise<AuditEntry[]> {
  try {
    const sb = supabaseEnv();
    if (sb) {
      const sid = encodeURIComponent(await sessionId());
      const rows = (await supabaseRest(sb, `audit_log?entry->>session=eq.${sid}&select=entry&order=id.desc&limit=${limit}`)) as {
        entry: AuditEntry & { session?: string };
      }[];
      return rows.map(({ entry }) => {
        const e = { ...entry };
        delete e.session;
        return e;
      });
    }
    const text = await fs.readFile(FILE(), "utf8");
    return text.trim().split("\n").filter(Boolean).slice(-limit).reverse().map((l) => JSON.parse(l) as AuditEntry);
  } catch {
    return [];
  }
}

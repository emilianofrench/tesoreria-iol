import fs from "node:fs/promises";
import path from "node:path";
import type { AuditEntry } from "@/lib/contracts";

const FILE = () => path.join(process.cwd(), "data", process.env.AUDIT_FILE || "audit-log.jsonl");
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
    await fs.mkdir(path.dirname(FILE()), { recursive: true });
    await fs.appendFile(FILE(), JSON.stringify(line) + "\n", "utf8");
  } catch (err) {
    console.error("[audit] no se pudo escribir", err instanceof Error ? err.message : err);
  }
}

export async function readAudit(limit = 50): Promise<AuditEntry[]> {
  try {
    const text = await fs.readFile(FILE(), "utf8");
    return text.trim().split("\n").filter(Boolean).slice(-limit).reverse().map((l) => JSON.parse(l) as AuditEntry);
  } catch {
    return [];
  }
}

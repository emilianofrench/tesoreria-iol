import { z } from "zod";
import type { FlowUploadResult } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { CANONICAL, parseFlow } from "@/lib/engine/flow";
import { fail, handle } from "@/lib/server/http";
import { readJson, writeJson } from "@/lib/server/store";

const body = z.object({
  uploadId: z.string(),
  mapping: z.record(z.string(), z.enum(CANONICAL as unknown as [string, ...string[]])),
});

export const POST = handle(async (req: Request): Promise<FlowUploadResult> => {
  const { uploadId, mapping } = body.parse(await req.json());
  const pending = await readJson<{ uploadId: string; name: string; rows: unknown[][] }>("flow-pending");
  if (!pending || pending.uploadId !== uploadId) return fail("NOT_FOUND", "La carga expiró; volvé a subir el archivo.");
  const values = Object.values(mapping);
  if (values.filter((v) => v === "mes").length !== 1) fail("VALIDATION", "Tiene que haber exactamente una columna 'mes'.");
  const parsed = parseFlow(pending.rows, mapping as Parameters<typeof parseFlow>[1]);
  const saved = parsed.errors.length === 0 && parsed.rows.length > 0;
  if (saved) await writeJson("flow", { rows: parsed.rows, fileName: pending.name, mapping, uploadedAt: new Date().toISOString() });
  await audit({ action: "upload", params: { file: pending.name, mapping }, response: { rows: parsed.rows.length, errors: parsed.errors.length }, reason: "mapeo confirmado por el usuario" });
  return { status: saved ? "ok" : "error", rows: parsed.rows, errors: parsed.errors, saved };
});

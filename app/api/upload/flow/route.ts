import type { FlowUploadResult, MonthlyFlowRow } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { parseFlow } from "@/lib/engine/flow";
import { proposeMapping } from "@/lib/server/claude";
import { handle } from "@/lib/server/http";
import { readUpload } from "@/lib/server/sheet";
import { readJson, writeJson } from "@/lib/server/store";

export const GET = handle(async () => readJson<{ rows: MonthlyFlowRow[] }>("flow"));

export const POST = handle(async (req: Request): Promise<FlowUploadResult> => {
  const { name, rows } = await readUpload(req);
  const parsed = parseFlow(rows);
  if (parsed.unknownColumns.length > 0 || (parsed.errors.length && parsed.errors[0].rowNumber === 0)) {
    // Columnas no reconocidas → Claude propone el mapeo; el usuario confirma.
    const proposal = await proposeMapping(parsed.headers, rows.slice(1, 4));
    const uploadId = `up-${Date.now().toString(36)}`;
    await writeJson("flow-pending", { uploadId, name, rows });
    await audit({ action: "upload", params: { file: name, kind: "flujo" }, response: { proposal }, reason: "requiere mapeo" });
    return { status: "needs_mapping", proposal, uploadId, errors: [], saved: false };
  }
  const saved = parsed.errors.length === 0 && parsed.rows.length > 0;
  if (saved) await writeJson("flow", { rows: parsed.rows, fileName: name, uploadedAt: new Date().toISOString() });
  await audit({ action: "upload", params: { file: name, kind: "flujo" }, response: { rows: parsed.rows.length, errors: parsed.errors.length }, reason: saved ? "guardado" : "con errores" });
  return { status: saved ? "ok" : "error", rows: parsed.rows, errors: parsed.errors, saved };
});

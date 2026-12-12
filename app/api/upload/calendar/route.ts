import type { CalendarRow, CalendarUploadResult } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { parseCalendar } from "@/lib/engine/calendar";
import { handle } from "@/lib/server/http";
import { readUpload } from "@/lib/server/sheet";
import { readJson, writeJson } from "@/lib/server/store";

export const GET = handle(async () => readJson<{ rows: CalendarRow[] }>("calendar"));

export const POST = handle(async (req: Request) => {
  const { name, rows } = await readUpload(req);
  const parsed = parseCalendar(rows);
  const saved = parsed.errors.length === 0;
  if (saved) await writeJson("calendar", { rows: parsed.rows, fileName: name, uploadedAt: new Date().toISOString() });
  await audit({ action: "upload", params: { file: name, kind: "calendario" }, response: { rows: parsed.rows.length, errors: parsed.errors.length }, reason: saved ? "guardado" : "con errores" });
  return { rows: parsed.rows, errors: parsed.errors, saved } satisfies CalendarUploadResult;
});

import { z } from "zod";
import type { CalendarRow, CalendarUploadResult } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { parseCalendar } from "@/lib/engine/calendar";
import { handle } from "@/lib/server/http";
import { readUpload } from "@/lib/server/sheet";
import { readJson, writeJson } from "@/lib/server/store";

export const GET = handle(async () => readJson<{ rows: CalendarRow[] }>("calendar"));

async function save(name: string, rows: unknown[][]): Promise<CalendarUploadResult> {
  const parsed = parseCalendar(rows);
  const saved = parsed.errors.length === 0;
  if (saved) await writeJson("calendar", { rows: parsed.rows, fileName: name, uploadedAt: new Date().toISOString() });
  await audit({ action: "upload", params: { file: name, kind: "calendario" }, response: { rows: parsed.rows.length, errors: parsed.errors.length }, reason: saved ? "guardado" : "con errores" });
  return { rows: parsed.rows, errors: parsed.errors, saved };
}

export const POST = handle(async (req: Request) => {
  const { name, rows } = await readUpload(req);
  return save(name, rows);
});

const manual = z.object({
  rows: z
    .array(z.object({ fecha: z.string(), concepto: z.string().max(80), monto: z.number().positive().max(1e13), tipo: z.enum(["ingreso", "egreso"]), recurrencia: z.enum(["unica", "mensual", "quincenal"]) }))
    .min(1)
    .max(500),
});

/** Carga a mano: reemplaza el calendario completo, con las mismas validaciones que el Excel. */
export const PUT = handle(async (req: Request) => {
  const { rows } = manual.parse(await req.json());
  return save("carga a mano", [["fecha", "concepto", "monto", "tipo", "recurrencia"], ...rows.map((r) => [r.fecha, r.concepto, r.monto, r.tipo, r.recurrencia])]);
});

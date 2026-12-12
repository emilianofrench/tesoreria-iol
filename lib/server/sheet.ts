import "server-only";
import * as XLSX from "xlsx";
import { fail } from "./http";

/** Lee la primera hoja de un .xlsx/.xls/.csv subido como matriz (fila 0 = encabezados). */
export async function readUpload(req: Request): Promise<{ name: string; rows: unknown[][] }> {
  const form = await req.formData().catch(() => fail("VALIDATION", "Mandá el archivo como multipart/form-data en el campo 'file'."));
  const file = form.get("file");
  if (!(file instanceof File)) return fail("VALIDATION", "Falta el archivo (campo 'file').");
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return fail("VALIDATION", "El archivo tiene que ser .xlsx o .csv.");
  if (file.size > 5_000_000) return fail("VALIDATION", "El archivo supera los 5 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  const wb = /\.csv$/i.test(file.name) ? XLSX.read(buf.toString("utf8"), { type: "string", raw: true }) : XLSX.read(buf);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return fail("VALIDATION", "El archivo no tiene hojas.");
  return { name: file.name, rows: XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null }) };
}

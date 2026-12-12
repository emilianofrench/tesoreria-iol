import fs from "node:fs/promises";
import path from "node:path";
import { fail, handle } from "@/lib/server/http";

const FILES: Record<string, string> = {
  "calendario.xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "calendario.csv": "text/csv; charset=utf-8",
  "flujo.xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "flujo-columnas-raras.xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/samples/[name]">) => {
  const { name } = await ctx.params;
  const type = FILES[name] ?? fail("NOT_FOUND", `No existe el ejemplo ${name}`);
  const buf = await fs.readFile(path.join(process.cwd(), "data", "samples", name));
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"` } });
});

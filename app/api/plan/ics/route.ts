import type { Plan } from "@/lib/contracts";
import { buildIcs } from "@/lib/engine/ics";
import { serverTranslate } from "@/lib/i18n/server";
import { fail, handle } from "@/lib/server/http";
import { readJson } from "@/lib/server/store";

/** Pagos y vencimientos del último plan, para Google Calendar, Outlook o el calendario del teléfono. */
export const GET = handle(async () => {
  const plan = (await readJson<Plan>("plan")) ?? fail("MISSING_DATA", "Armá el plan primero.");
  return new Response(buildIcs(plan, await serverTranslate()), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="vencimientos-tesoreria.ics"', "Cache-Control": "no-store" },
  });
});

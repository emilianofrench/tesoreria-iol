import { z } from "zod";
import type { LateCollectionResult } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { lateCollection } from "@/lib/engine/guardian";
import { fail, handle } from "@/lib/server/http";
import { guardianContext, hourBA, proposeRescue } from "@/lib/server/guardian";

const body = z.object({
  eventId: z.string().optional(),
  delayDays: z.number().int().min(1).max(90),
});

/** "¿Y si me pagan tarde?": corre un ingreso del calendario y ve si el efectivo aguanta hasta que entre. */
export const POST = handle(async (req: Request): Promise<LateCollectionResult> => {
  const request = body.parse(await req.json());
  const ctx = await guardianContext();
  const { plan, analysis, onboarding, holidays, fciPosition } = ctx;
  const result =
    lateCollection({ plan, analysis, request, fciPosition, fciTna: onboarding.policy.fciEstimatedTna, holidays, hourBA: hourBA() }) ??
    fail("VALIDATION", "No hay cobranzas futuras en el calendario para atrasar.");
  await proposeRescue(result, ctx, `cobranza atrasada: ${result.event.concept}`);
  await audit({ action: "guardian_late_collection", params: request, response: result, reason: result.message });
  return result;
});

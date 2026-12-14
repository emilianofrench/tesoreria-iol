import { z } from "zod";
import type { GuardianResult } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { guard } from "@/lib/engine/guardian";
import { isValidIsoDate } from "@/lib/engine/businessDays";
import { handle } from "@/lib/server/http";
import { guardianContext, hourBA, proposeRescue } from "@/lib/server/guardian";

const body = z.object({
  amount: z.number().int().positive(),
  date: z.string().refine(isValidIsoDate, "Fecha inválida (AAAA-MM-DD)"),
  concept: z.string().optional(),
});

/** Pago imprevisto: ¿alcanza? Fuentes en orden de costo; nunca se rompe una caución. */
export const POST = handle(async (req: Request): Promise<GuardianResult> => {
  const request = body.parse(await req.json());
  const ctx = await guardianContext();
  const { plan, analysis, onboarding, holidays, fciPosition } = ctx;
  const result = guard({ plan, analysis, request, fciPosition, fciTna: onboarding.policy.fciEstimatedTna, holidays, hourBA: hourBA() });
  await proposeRescue(result, ctx, request.concept);
  await audit({ action: "guardian", params: request, response: result, reason: result.message });
  return result;
});

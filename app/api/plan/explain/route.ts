import { z } from "zod";
import type { ExplainResponse, Plan } from "@/lib/contracts";
import { explainPlan } from "@/lib/server/claude";
import { fail, handle } from "@/lib/server/http";
import { readJson } from "@/lib/server/store";

export const POST = handle(async (req: Request): Promise<ExplainResponse> => {
  const { planId } = z.object({ planId: z.string().optional() }).parse(await req.json().catch(() => ({})));
  const plan = (await readJson<Plan>("plan")) ?? fail("MISSING_DATA", "Todavía no hay un plan calculado.");
  if (planId && planId !== plan.id) fail("NOT_FOUND", "El plan cambió; recargá la página.");
  const { explanation, model } = await explainPlan(plan);
  return { planId: plan.id, explanation, model };
});

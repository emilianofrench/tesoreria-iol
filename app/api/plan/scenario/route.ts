import { z } from "zod";
import type { ScenarioComparison } from "@/lib/contracts";
import { SCENARIO_LIMITS, scenarioSide } from "@/lib/engine/scenario";
import { computePlan, requireOnboarding } from "@/lib/server/domain";
import { handle } from "@/lib/server/http";

const int = ([min, max]: readonly [number, number]) => z.coerce.number().int().min(min).max(max);

/** "¿Y si vendo 20 % menos?": recalcula el plan con otros supuestos. Solo lectura: no guarda nada. */
export const GET = handle(async (req: Request): Promise<ScenarioComparison> => {
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const { policy } = await requireOnboarding();
  const change = z
    .object({
      sales: int(SCENARIO_LIMITS.sales).default(0),
      spend: int(SCENARIO_LIMITS.spend).default(0),
      cushionDays: z.coerce.number().int().min(0).max(180).default(policy.cushionDays),
    })
    .parse(q);
  const [now, then] = await Promise.all([computePlan(), computePlan(change)]);
  return {
    change,
    current: scenarioSide(now.analysis, now.plan, policy.cushionDays),
    scenario: scenarioSide(then.analysis, then.plan, change.cushionDays),
  };
});

import { handle } from "@/lib/server/http";
import { computeComparison } from "@/lib/server/compare";

/** GET /api/plan/compare → PlanComparison (dos planes vs plazo fijo). Solo lectura. */
export const GET = handle(async () => computeComparison());

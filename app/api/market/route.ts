import { handle } from "@/lib/server/http";
import { DEFAULT_POLICY, getMarket } from "@/lib/server/domain";
import { readJson } from "@/lib/server/store";
import type { Onboarding } from "@/lib/contracts";

export const GET = handle(async () => {
  const ob = await readJson<Onboarding>("onboarding");
  return getMarket(ob?.policy.maxCaucionDays ?? DEFAULT_POLICY.maxCaucionDays);
});

import type { Onboarding } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { config } from "@/lib/config";
import { handle } from "@/lib/server/http";
import { onboardingSchema } from "@/lib/server/domain";
import { readJson, writeJson } from "@/lib/server/store";

export const GET = handle(async () => readJson<Onboarding>("onboarding"));

export const PUT = handle(async (req: Request) => {
  const body = onboardingSchema.parse(await req.json());
  const value: Onboarding = { ...body, completedAt: new Date().toISOString() };
  await writeJson("onboarding", value);
  await audit({ action: "policy", params: body, response: null, reason: "onboarding guardado" });
  const warnings = body.policy.maxPerOperation > config.maxOperationArs
    ? [`Se aplicará el tope del servidor: $${config.maxOperationArs.toLocaleString("es-AR")} por operación.`]
    : [];
  return { ...value, warnings };
});

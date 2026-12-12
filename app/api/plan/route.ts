import type { Plan } from "@/lib/contracts";
import { handle } from "@/lib/server/http";
import { computePlan } from "@/lib/server/domain";
import { replaceProposed } from "@/lib/server/operations";
import { readJson, writeJson } from "@/lib/server/store";

export const GET = handle(async () => readJson<Plan>("plan"));

export const POST = handle(async () => {
  const { plan } = await computePlan();
  await writeJson("plan", plan);
  await replaceProposed("plan", plan.operations);
  return plan;
});

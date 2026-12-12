import { handle } from "@/lib/server/http";
import { computeAnalysis } from "@/lib/server/domain";

export const GET = handle(async () => (await computeAnalysis()).analysis);

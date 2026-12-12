import { handle } from "@/lib/server/http";
import { DEFAULT_POLICY } from "@/lib/server/domain";

export const GET = handle(async () => DEFAULT_POLICY);

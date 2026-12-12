import type { NextRequest } from "next/server";
import { readAudit } from "@/lib/audit";
import { handle } from "@/lib/server/http";

export const GET = handle(async (req: NextRequest) => {
  const limit = Math.min(500, Math.max(1, Number(req.nextUrl.searchParams.get("limit")) || 50));
  return readAudit(limit);
});

import { computeBonds } from "@/lib/server/bonds";
import { handle } from "@/lib/server/http";

export const GET = handle(async () => computeBonds());

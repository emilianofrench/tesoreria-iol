import { handle } from "@/lib/server/http";
import { prepare } from "@/lib/server/operations";

/** Solo se llama desde un clic explícito del usuario en /operar. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/operations/[id]/prepare">) => prepare((await ctx.params).id));

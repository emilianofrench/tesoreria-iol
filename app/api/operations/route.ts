import { handle } from "@/lib/server/http";
import { listOperations } from "@/lib/server/operations";

export const GET = handle(async () => listOperations());

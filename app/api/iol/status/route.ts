import { getIol } from "@/lib/iol";
import { handle } from "@/lib/server/http";

export const GET = handle(async () => getIol().getStatus());

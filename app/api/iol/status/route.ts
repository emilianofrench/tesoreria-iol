import type { IolStatus } from "@/lib/contracts";
import { getIol } from "@/lib/iol";
import { iolAuthSource } from "@/lib/iol/oauth";
import { handle } from "@/lib/server/http";

export const GET = handle(async (): Promise<IolStatus> => {
  const iol = getIol();
  const status = await iol.getStatus();
  return { ...status, auth: iol.mock ? "none" : await iolAuthSource() };
});

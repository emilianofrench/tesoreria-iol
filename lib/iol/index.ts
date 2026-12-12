import "server-only";
import { config } from "@/lib/config";
import type { IolAdapter } from "./adapter";
import { liveAdapter } from "./live";
import { mockAdapter } from "./mock";
import { withSafety } from "./safe";

export type * from "./adapter";
export { IolError } from "./errors";

/** Punto de entrada para route handlers: adaptador real o mock, siempre con topes y audit. */
export function getIol(): IolAdapter {
  return withSafety(config.iolMock ? mockAdapter : liveAdapter, { maxOperationArs: config.maxOperationArs });
}

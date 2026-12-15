import { enChat } from "./en-chat";
import { enPanel } from "./en-panel";
import { enServer } from "./en-server";
import type { Dictionary } from "./translate";

/** Inglés. Caución = "repo"; colchón = "cushion"; FCI = "fund". Se carga solo cuando hace falta. */
export const en: Dictionary = { ...enServer, ...enPanel, ...enChat };

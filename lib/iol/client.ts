import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { config } from "@/lib/config";
import { IolError, toIolError } from "./errors";

/**
 * Cliente MCP de IOL (Streamable HTTP + Bearer). Una conexión por token, reutilizada; si falla,
 * se descarta y la próxima llamada reconecta. El token sale de la sesión "Conectar con IOL"
 * (cookie OAuth, lib/iol/oauth.ts) o, si no hay, de IOL_MCP_TOKEN.
 */
type Global = typeof globalThis & { __iolClient?: { token: string; client: Promise<Client> } };
const g = globalThis as Global;

async function resolveToken(): Promise<string | undefined> {
  try {
    // Import dinámico: fuera de Next (scripts, tests) no hay cookies y se usa la variable de entorno.
    const { getIolAccessToken } = await import("./oauth");
    return (await getIolAccessToken())?.token;
  } catch {
    return config.iolToken;
  }
}

export async function connectIol(token?: string): Promise<Client> {
  token ??= await resolveToken();
  if (!token) throw new IolError("IOL_UNAUTHORIZED", "No hay conexión con IOL: tocá “Conectar con IOL” (o cargá IOL_MCP_TOKEN en .env.local).");
  const transport = new StreamableHTTPClientTransport(new URL(config.iolUrl), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "tesorero-iol", version: "0.1.0" });
  await client.connect(transport);
  return client;
}

async function getClient(): Promise<Client> {
  const token = await resolveToken();
  if (!token) return connectIol(token);
  if (g.__iolClient?.token !== token) {
    resetIolClient();
    const client = connectIol(token).catch((e: unknown) => {
      if (g.__iolClient?.token === token) g.__iolClient = undefined;
      throw e;
    });
    g.__iolClient = { token, client };
  }
  return g.__iolClient!.client;
}

export function resetIolClient(): void {
  const p = g.__iolClient?.client;
  g.__iolClient = undefined;
  p?.then((c) => c.close()).catch(() => undefined);
}

/**
 * Llama una herramienta y devuelve el payload JSON (structuredContent o el primer
 * bloque de texto parseado). Lanza IolError si la herramienta devuelve isError.
 */
export async function callIolTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  try {
    const client = await getClient();
    const res = await client.callTool({ name, arguments: args });
    const payload = extractPayload(res);
    if (res.isError) {
      const msg = typeof payload === "string" ? payload : JSON.stringify(payload);
      throw new IolError("IOL_REJECTED", msg || `IOL rechazó ${name}`, payload);
    }
    return payload;
  } catch (err) {
    const e = toIolError(err);
    if (e.code === "IOL_UNAUTHORIZED" || e.code === "IOL_UNAVAILABLE") resetIolClient();
    throw e;
  }
}

export function extractPayload(res: Record<string, unknown>): unknown {
  if (res.structuredContent !== undefined && res.structuredContent !== null) return res.structuredContent;
  const content = Array.isArray(res.content) ? (res.content as unknown[]) : [];
  for (const block of content) {
    if (block && typeof block === "object" && (block as { type?: unknown }).type === "text") {
      const text = String((block as { text?: unknown }).text ?? "");
      try {
        return JSON.parse(text) as unknown;
      } catch {
        return text;
      }
    }
  }
  return null;
}

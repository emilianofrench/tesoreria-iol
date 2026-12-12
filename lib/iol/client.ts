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
// Máximo de llamadas simultáneas al MCP: muchas en paralelo hacen fallar el transporte Streamable HTTP.
const MAX_IN_FLIGHT = 3;
let inFlight = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((r) => waiting.push(r));
  inFlight++;
  try {
    return await fn();
  } finally {
    inFlight--;
    waiting.shift()?.();
  }
}

async function callOnce(name: string, args: Record<string, unknown>): Promise<unknown> {
  const client = await getClient();
  const res = await client.callTool({ name, arguments: args });
  const payload = extractPayload(res);
  if (res.isError) {
    const msg = typeof payload === "string" ? payload : JSON.stringify(payload);
    throw new IolError("IOL_REJECTED", msg || `IOL rechazó ${name}`, payload);
  }
  return payload;
}

export async function callIolTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  return slot(async () => {
    try {
      return await callOnce(name, args);
    } catch (err) {
      const e = toIolError(err);
      if (e.code === "IOL_UNAUTHORIZED") {
        resetIolClient();
        throw e;
      }
      if (e.code !== "IOL_UNAVAILABLE") throw e;
      // Falla de transporte: un reintento con una conexión nueva.
      console.warn(`[iol] ${name}: ${String(e.details ?? e.message).slice(0, 200)} → reintento`);
      resetIolClient();
      try {
        return await callOnce(name, args);
      } catch (err2) {
        const e2 = toIolError(err2);
        if (e2.code === "IOL_UNAUTHORIZED" || e2.code === "IOL_UNAVAILABLE") resetIolClient();
        throw e2;
      }
    }
  });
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

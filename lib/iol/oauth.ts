import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import {
  discoverAuthorizationServerMetadata,
  exchangeAuthorization,
  refreshAuthorization,
  registerClient,
  startAuthorization,
} from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";
import { config } from "@/lib/config";

/**
 * "Conectar con IOL": OAuth 2.0 con registro dinámico + PKCE contra el servidor de autorización
 * del MCP de IOL (el mismo flujo que el "Quick OAuth Flow" del Inspector, pero dentro de la app).
 *
 * El token queda en una cookie httpOnly cifrada (AES-256-GCM) de la sesión del usuario: nunca
 * llega al navegador en claro ni se guarda en disco. Si no hay cookie, se usa IOL_MCP_TOKEN.
 */

const SESSION_COOKIE = "iol_session";
const PENDING_COOKIE = "iol_oauth_pending";

interface Session {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms
  clientId: string;
  clientSecret?: string;
}

interface Pending {
  state: string;
  codeVerifier: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  returnTo: string;
}

// ─────────── Cifrado de cookies ───────────

function key(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("Falta SESSION_SECRET para cifrar la sesión de IOL.");
  }
  return crypto.createHash("sha256").update(secret || "tesorero-iol-dev-secret").digest();
}

function seal(value: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

function unseal<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  try {
    const buf = Buffer.from(raw, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

// ─────────── Servidor de autorización ───────────

const issuer = () => new URL(config.iolUrl);

async function metadata() {
  const m = await discoverAuthorizationServerMetadata(issuer());
  if (!m) throw new Error("IOL no publica la metadata de OAuth.");
  return m;
}

/** El registro dinámico se reutiliza por redirect URI mientras viva el proceso. */
type Global = typeof globalThis & { __iolOAuthClients?: Map<string, OAuthClientInformationFull> };
const g = globalThis as Global;

async function clientFor(redirectUri: string): Promise<OAuthClientInformationFull> {
  g.__iolOAuthClients ??= new Map();
  const cached = g.__iolOAuthClients.get(redirectUri);
  if (cached) return cached;
  const info = await registerClient(issuer(), {
    metadata: await metadata(),
    clientMetadata: {
      client_name: "Tesorero IOL",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
  });
  g.__iolOAuthClients.set(redirectUri, info);
  return info;
}

/** Paso 1: arma la URL de login de IOL y guarda el verificador PKCE en una cookie corta. */
export async function beginIolLogin(origin: string, returnTo: string): Promise<URL> {
  const redirectUri = `${origin}/api/iol/callback`;
  const client = await clientFor(redirectUri);
  const state = crypto.randomBytes(16).toString("base64url");
  const { authorizationUrl, codeVerifier } = await startAuthorization(issuer(), {
    metadata: await metadata(),
    clientInformation: client,
    redirectUrl: redirectUri,
    state,
    resource: issuer(),
  });
  const pending: Pending = { state, codeVerifier, clientId: client.client_id, clientSecret: client.client_secret, redirectUri, returnTo };
  (await cookies()).set(PENDING_COOKIE, seal(pending), cookieOpts(10 * 60));
  return authorizationUrl;
}

/** Paso 2: IOL vuelve con `code`; se cambia por el token y se guarda la sesión. Devuelve a dónde volver. */
export async function finishIolLogin(code: string, state: string): Promise<string> {
  const jar = await cookies();
  const pending = unseal<Pending>(jar.get(PENDING_COOKIE)?.value);
  jar.delete(PENDING_COOKIE);
  if (!pending) throw new Error("La conexión con IOL venció. Volvé a intentar.");
  if (pending.state !== state) throw new Error("La respuesta de IOL no coincide con el pedido (state).");
  const tokens = await exchangeAuthorization(issuer(), {
    metadata: await metadata(),
    clientInformation: { client_id: pending.clientId, client_secret: pending.clientSecret },
    authorizationCode: code,
    codeVerifier: pending.codeVerifier,
    redirectUri: pending.redirectUri,
    resource: issuer(),
  });
  await saveSession({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
    clientId: pending.clientId,
    clientSecret: pending.clientSecret,
  });
  return pending.returnTo;
}

async function saveSession(s: Session) {
  (await cookies()).set(SESSION_COOKIE, seal(s), cookieOpts(30 * 24 * 3600));
}

export async function clearIolSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Lee la cookie fuera de un request (scripts) → null sin romper. */
async function readSession(): Promise<Session | null> {
  try {
    return unseal<Session>((await cookies()).get(SESSION_COOKIE)?.value);
  } catch {
    return null;
  }
}

/**
 * Token para llamar al MCP: el de la sesión OAuth (renovado si está por vencer) o, si no hay,
 * IOL_MCP_TOKEN de .env.local.
 */
export async function getIolAccessToken(): Promise<{ token: string; source: "oauth" | "env" } | null> {
  const s = await readSession();
  if (s) {
    if (s.refreshToken && s.expiresAt && s.expiresAt - Date.now() < 60_000) {
      try {
        const t = await refreshAuthorization(issuer(), {
          metadata: await metadata(),
          clientInformation: { client_id: s.clientId, client_secret: s.clientSecret },
          refreshToken: s.refreshToken,
          resource: issuer(),
        });
        const next: Session = {
          ...s,
          accessToken: t.access_token,
          refreshToken: t.refresh_token ?? s.refreshToken,
          expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : undefined,
        };
        await saveSession(next).catch(() => undefined); // solo se puede escribir en route handlers
        return { token: next.accessToken, source: "oauth" };
      } catch {
        // si el refresh falla, se intenta con el token actual; un 401 pide reconectar
      }
    }
    return { token: s.accessToken, source: "oauth" };
  }
  return config.iolToken ? { token: config.iolToken, source: "env" } : null;
}

export async function iolAuthSource(): Promise<"oauth" | "env" | "none"> {
  return (await getIolAccessToken())?.source ?? "none";
}

import { cookies } from "next/headers";

/**
 * Sesión del visitante: cada navegador tiene su propio estado (onboarding, plan, operaciones, audit).
 * La cookie la crea proxy.ts en la primera visita. Fuera de un request (tests, scripts) vale "local".
 */
export const SESSION_COOKIE = "tsid";
export const SESSION_ID = /^[a-z0-9-]{16,64}$/;

export async function sessionId(): Promise<string> {
  try {
    const sid = (await cookies()).get(SESSION_COOKIE)?.value;
    return sid && SESSION_ID.test(sid) ? sid : "local";
  } catch (err) {
    // Las señales internas de Next (render dinámico, prerender) traen `digest`: hay que dejarlas pasar.
    if (err && typeof err === "object" && "digest" in err) throw err;
    return "local"; // fuera de un request (tests, scripts)
  }
}

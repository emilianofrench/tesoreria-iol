import "server-only";
import { cookies } from "next/headers";
import type { Lang } from "./index";
import { en } from "./en";
import { createTranslator } from "./translate";

/** Idioma del visitante según la cookie `lang`. Español si no hay request (tests, cron). */
export async function requestLang(): Promise<Lang> {
  try {
    return (await cookies()).get("lang")?.value === "en" ? "en" : "es";
  } catch {
    return "es";
  }
}

let translator: ReturnType<typeof createTranslator> | undefined;

/** Para lo que el servidor entrega ya terminado (el .ics y la confirmación simulada). */
export async function serverTranslate(): Promise<(s: string) => string> {
  if ((await requestLang()) === "es") return (s) => s;
  translator ??= createTranslator(en);
  return translator.translate;
}

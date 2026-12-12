import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

/** Persistencia en archivos JSON dentro de data/ (sin base de datos). */
const DIR = path.join(process.cwd(), "data");

export type StoreKey = "onboarding" | "calendar" | "flow" | "flow-pending" | "plan" | "operations";

export async function readJson<T>(key: StoreKey): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, `${key}.json`), "utf8")) as T;
  } catch {
    return null;
  }
}

export async function writeJson<T>(key: StoreKey, value: T): Promise<void> {
  await fs.mkdir(DIR, { recursive: true });
  const file = path.join(DIR, `${key}.json`);
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(tmp, file);
}

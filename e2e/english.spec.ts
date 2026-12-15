import type { Page } from "@playwright/test";
import { expect, loadDemo, send, test } from "./app";

/** Nombres propios y columnas del Excel: no se traducen. */
const NAMES = /mes · ingresos · [\w ·]+|Distribuidora del Sur SRL|\*?cauciones?\*?|Español|Julián|HackaIOL|Premier Renta[\w ]*|vencimientos-tesoreria|[A-Z][\w.]*(?: [\w.]+)* (?:Renta|Ahorro|Pesos)[\w ]*/g;
const SPANISH = /[áéíóúñ¿¡]|\b(el|los|las|del|para|con|que|una|por|pago|pagos|plata|días|dias|mes|meses|vence|saldo|egreso|ingreso|mensual|unica|bajo|alto)\b/i;

async function leftovers(page: Page): Promise<string[]> {
  const text = await page.evaluate(() => {
    const attrs = [...document.querySelectorAll("[aria-label],[title],[placeholder]")].flatMap((e) => ["aria-label", "title", "placeholder"].map((a) => e.getAttribute(a) ?? ""));
    return [document.body.innerText, ...attrs].join("\n");
  });
  return [...new Set(text.split("\n").map((l) => l.trim()).filter((l) => SPANISH.test(l.replace(NAMES, ""))))];
}

test("el chat en inglés, de punta a punta", async ({ page }) => {
  await loadDemo(page, "/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await send(page, "What if I have to pay $5M on Monday?");
  await expect(page.getByText(/The repos are left untouched/).first()).toBeVisible();
  await send(page, "What if the customer pays me 15 days late?");
  await expect(page.getByText(/You're fine|You don't make it|It won't arrive in time/).first()).toBeVisible();
  await send(page, "What if I sell 20% less?");
  await expect(page.getByText("Scenario comparison")).toBeVisible();
  await send(page, "Explain the plan");
  await expect(page.getByText(/available right away/)).toBeVisible();
  await send(page, "Today's orders");
  await expect(page.getByRole("button", { name: "Prepare", exact: true }).first()).toBeVisible();
  for (const chip of ["Repo ladder", "How much will I earn?", "Treasury bills vs. repos", "See the analysis", "Compare plans"]) {
    await page.getByRole("button", { name: /More options/ }).click();
    await page.getByRole("button", { name: chip, exact: true }).click();
    await expect(page.getByText("TesorerIA is calculating…")).toBeHidden();
    await page.waitForTimeout(400);
  }
  await expect(page.getByText("Cautious").first()).toBeVisible();
  expect(await leftovers(page)).toEqual([]);
});

test("el resto de las páginas en inglés", async ({ page }) => {
  test.slow(); // recorre diez páginas
  await loadDemo(page, "/en");
  for (const path of ["/plan", "/analisis", "/operar", "/guardian", "/datos", "/onboarding", "/audit", "/informe", "/calculadora", "/como-esta-hecho"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect.soft(await leftovers(page), path).toEqual([]);
  }
});

test("el selector cambia de idioma y lo recuerda", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("button", { name: /^See the demo/ }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /^See the demo/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("button", { name: /^Ver la demo/ }).first()).toBeVisible();
});

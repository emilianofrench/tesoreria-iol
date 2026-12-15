import { expect, test as base, type Page } from "@playwright/test";

let visitor = 0;

/** Cada prueba arranca sin datos y falla si el navegador registra un error. */
export const test = base.extend<{ page: Page }>({
  // Cada prueba es otra persona: si no, entre todas superan el límite de escrituras por minuto e IP.
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ "x-forwarded-for": `10.${Date.now() % 250}.${Math.floor(Math.random() * 250)}.${++visitor % 250}` });
  },
  page: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      // 404: "todavía no hay plan" es una respuesta esperada. El script de Analytics solo existe en Vercel.
      if (m.type() === "error" && !/status of (404|422)|_vercel/.test(m.text() + m.location().url)) errors.push(m.text());
    });
    await page.request.post("/api/session/reset");
    await provide(page);
    expect(errors, "errores en la consola").toEqual([]);
  },
});

export { expect };

export const input = (page: Page) => page.locator("main form input").last();

export async function send(page: Page, text: string) {
  await expect(input(page)).toBeEnabled();
  await input(page).fill(text);
  await input(page).press("Enter");
}

export async function loadDemo(page: Page, path: "/" | "/en" = "/") {
  await page.goto(path);
  await page.getByRole("button", { name: path === "/en" ? /^See the demo/ : /^Ver la demo/ }).first().click();
  await expect(page.getByText(path === "/en" ? "days of expenses covered" : "días de gastos cubiertos").last()).toBeVisible();
}

import { expect, loadDemo, send, test } from "./app";

test("la primera pantalla ofrece los tres caminos", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Ver la demo/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /Probar con mis datos/ }).click();
  await expect(page.getByText("Contame de tu empresa")).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: /Cómo está hecho/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("el código calcula");
});

test("demo completa, imprevisto y escenario", async ({ page }) => {
  await loadDemo(page);

  await send(page, "¿y si el lunes tengo que pagar $5 M?");
  await expect(page.getByText(/Las cauciones no se tocan/).first()).toBeVisible();

  await send(page, "¿y si vendo 20 % menos?");
  await expect(page.getByText("Comparador de escenarios")).toBeVisible();
  const covered = page.getByRole("row", { name: /Días de gastos cubiertos/ });
  const before = await covered.innerText();
  const sales = page.getByRole("slider", { name: /Ventas y cobranzas/ });
  await expect(sales).toHaveValue("-20");
  await page.getByRole("slider", { name: /Gastos/ }).fill("40");
  await expect.poll(() => covered.innerText()).not.toBe(before);
});

test("el escenario no cambia el plan guardado", async ({ page }) => {
  await loadDemo(page);
  const plan = await (await page.request.get("/api/plan")).json();
  const res = await page.request.get("/api/plan/scenario?sales=-60&spend=60&cushionDays=90");
  expect(res.ok()).toBe(true);
  expect(await (await page.request.get("/api/plan")).json()).toEqual(plan);
  expect((await page.request.get("/api/plan/scenario?sales=-900")).status()).toBe(400);
});

test("una operación pasa por preparar, confirmar y verificar", async ({ page, context }) => {
  await loadDemo(page);
  await page.getByRole("button", { name: "Operaciones de hoy" }).click();
  await page.getByRole("button", { name: "Preparar", exact: true }).first().click();
  await page.getByRole("button", { name: "Sí, preparar" }).click();
  const link = page.getByRole("link", { name: /Confirmar en IOL/ }).first();
  await expect(link).toBeVisible();
  const [iol] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await iol.getByRole("button", { name: "Confirmar" }).click();
  await iol.close();
  await page.getByRole("button", { name: "Verificar estado" }).first().click();
  await expect(page.getByText("Ejecutada", { exact: true }).first()).toBeVisible();
});

test("cargar un pago escribiéndolo y bajar el calendario", async ({ page }) => {
  await loadDemo(page);
  await send(page, "agregá seguro, 2 millones, todos los 5");
  await expect(page.getByPlaceholder("Alquiler, sueldos…").first()).toHaveValue("Seguro");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText(/Guardé los cambios y recalculé el plan/)).toBeVisible();
  const ics = await page.request.get("/api/plan/ics");
  expect(await ics.text()).toContain("Seguro");
});

test("la voz arranca apagada y se puede prender", async ({ page }) => {
  await page.goto("/");
  const voice = page.getByRole("button", { name: /Activar voz/ });
  await expect(voice).toHaveAttribute("aria-pressed", "false");
  await voice.click();
  await expect(page.getByRole("button", { name: /Voz prendida/ })).toHaveAttribute("aria-pressed", "true");
});

test("modo oscuro: se activa con el ícono, se recuerda y el informe sigue en blanco", async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await loadDemo(page);
  const light = await background();
  await page.getByRole("button", { name: "Activar modo oscuro" }).click();
  const dark = await background();
  expect(dark).not.toBe(light);
  await page.reload();
  await expect(page.getByRole("button", { name: "Activar modo claro" })).toBeVisible();
  expect(await background()).toBe(dark);
  await page.goto("/informe");
  await expect(page.locator(".informe")).toBeVisible();
  await expect.poll(background).toBe(light);
  await page.goto("/");
  await page.getByRole("button", { name: "Activar modo claro" }).click();
  await expect.poll(background).toBe(light);
});

test("en el celular nada se sale de la pantalla", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await loadDemo(page);
  for (const path of ["/", "/plan", "/operar", "/calculadora", "/como-esta-hecho"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // Letras algo más anchas, como en otros sistemas: tiene que entrar igual.
    await page.addStyleTag({ content: "body { letter-spacing: 0.4px }" });
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});

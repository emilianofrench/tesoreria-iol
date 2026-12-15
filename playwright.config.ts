import { defineConfig } from "@playwright/test";

const PORT = 3100;

/**
 * Pruebas en un navegador real contra la app compilada, con IOL simulado y sin Claude.
 * Antes hay que correr `npm run build`. En local usa el Edge o Chrome instalado: PW_CHANNEL=msedge.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1, // en modo archivos hay un solo estado para todos
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/calculadora`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      IOL_MOCK: "true",
      STATE_DIR: ".e2e",
      CLAUDE_PROVIDER: "off",
      SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
    },
  },
});

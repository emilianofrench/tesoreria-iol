"use client";

import type { ReactNode } from "react";
import { Brand } from "@/components/layout/Brand";
import { Icon, type IconName } from "@/components/layout/icons";
import { DisplayControls } from "@/components/layout/Theme";
import { LinkButton } from "@/components/ui";
import { tr } from "@/lib/i18n";

const REPO = "https://github.com/emilianofrench/tesoreria-iol";
const file = (path: string) => `${REPO}/blob/main/${path}`;

const ROLES: { icon: IconName; who: string; does: string; items: string[] }[] = [
  {
    icon: "chat",
    who: "La IA",
    does: "propone y explica",
    items: ["Responde preguntas sobre el plan usando siete herramientas de solo lectura", "Explica el plan en palabras simples", "Propone cómo leer un Excel con otras columnas"],
  },
  {
    icon: "chart",
    who: "El código",
    does: "calcula",
    items: ["Montos, fechas, plazos, tasas y proyecciones", "Días hábiles y feriados de Argentina", "Que cada caución venza antes del pago que cubre"],
  },
  {
    icon: "shield",
    who: "El dueño",
    does: "aprueba",
    items: ["Cada operación necesita su clic", "Después la confirma en IOL, con un link de un solo uso", "Todo queda en un registro de auditoría"],
  },
];

const PARTS: { name: string; text: string; path: string }[] = [
  { name: "Motor", text: "TypeScript puro, sin red ni base de datos: entran saldos y pagos, sale el plan. Es la parte con más tests.", path: "lib/engine" },
  { name: "Adaptador de IOL", text: "Una sola interfaz con dos versiones: la real, que habla con el MCP de IOL, y la simulada, que usa esta demo con tasas reales del día.", path: "lib/iol" },
  { name: "Claude", text: "Modelo Haiku, con herramientas de solo lectura. Tiene un tope de gasto por día y de preguntas por visitante.", path: "lib/server/chat.ts" },
  { name: "Datos", text: "Supabase guarda el estado de cada visitante por separado. Una tarea diaria borra las sesiones sin uso.", path: "lib/server/store.ts" },
];

const DECISIONS: { title: string; text: string }[] = [
  {
    title: "La IA no hace ninguna cuenta",
    text: "Un modelo puede escribir un número equivocado con total seguridad. Por eso cada cifra sale del motor, que da siempre el mismo resultado y se puede probar.",
  },
  {
    title: "Si la IA falla, la demo sigue",
    text: "Sin saldo, sin conexión o pasado el tope, el chat entiende las preguntas más comunes con reglas propias y responde con los mismos números.",
  },
  {
    title: "El guardián nunca rompe una caución",
    text: "Ante un pago imprevisto usa primero el efectivo y después rescata el fondo. Si no alcanza, lo dice y muestra cuánto falta.",
  },
  {
    title: "La demo pública no toca plata real",
    text: "El modo real funciona con login oficial de IOL, pero la versión publicada está fija en modo simulado. Así cualquiera puede probar todo sin riesgo.",
  },
  {
    title: "El tesorero se dibuja con código",
    text: "El personaje 3D no usa un modelo descargado: son formas armadas con three.js, con gestos propios. Respeta la opción de reducir movimiento.",
  },
];

const SECURITY: string[] = [
  "Ninguna operación se envía sin validarla antes y sin un clic.",
  "El servidor rechaza cualquier monto mayor al tope por operación.",
  "Las claves viven solo en el servidor y nunca se registran.",
  "Las declaraciones juradas nunca se aceptan solas: se muestra el texto y se frena.",
  "Hay un límite de escrituras por visitante para frenar bots.",
];

const STACK = ["Next.js 16", "React 19", "TypeScript estricto", "Tailwind 4", "three.js", "Recharts", "Claude API", "MCP de IOL", "Supabase", "Vercel", "Vitest", "Playwright", "GitHub Actions"];

/** Página para quien quiere ver la ingeniería: qué hace cada parte y por qué. */
export function HowItsBuilt() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-gradient-to-b from-brand-deep to-[#1a1b1f] pt-5 pb-14 text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-8">
          <div className="flex items-center justify-between gap-3">
            <Brand compact />
            <DisplayControls />
          </div>
          <h1 className="mt-12 max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">{tr("La IA propone, el código calcula y el dueño aprueba")}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/70">
            {tr("TesorerIA es un tesorero para PyMEs conectado a IOL. Lo hicimos en el HackaIOL (ITBA × IOL Inversiones), donde salió 2.º, y lo seguimos mejorando. Así funciona por dentro.")}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <LinkButton href="/" variant="inverse">
              {tr("Probar la demo")}
            </LinkButton>
            <LinkButton href={REPO} variant="inverseGhost" target="_blank" rel="noopener">
              {tr("Ver el código en GitHub")}
            </LinkButton>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-14 sm:px-8">
        <Section title={tr("Quién hace qué")}>
          <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
            {ROLES.map((r) => (
              <div key={r.who} className="bg-surface p-6">
                <Icon name={r.icon} className="size-6 text-accent" />
                <h3 className="mt-3 text-lg font-semibold">
                  {tr(r.who)} <span className="font-normal text-ink-muted">{tr(r.does)}</span>
                </h3>
                <ul className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-ink-muted">
                  {r.items.map((i) => (
                    <li key={i}>{tr(i)}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        <Section title={tr("El recorrido de un pedido")} intro={tr("Por ejemplo: «¿y si el lunes tengo que pagar $ 5 M?».")}>
          <ol className="flex flex-col">
            <Step title={tr("El navegador")}>{tr("El chat reconoce que es un pago imprevisto, con monto y fecha, y se lo manda al servidor.")}</Step>
            <Step title={tr("La puerta de entrada")}>{tr("Le da a cada visitante su propia sesión y frena a quien manda demasiados pedidos.")}</Step>
            <Step title={tr("El motor")}>{tr("Recalcula el saldo de los próximos 90 días y busca de dónde sacar la plata, de la fuente más barata a la más cara.")}</Step>
            <Step title={tr("El adaptador de IOL")}>{tr("Si hay que rescatar un fondo, prepara la operación y la valida. Todavía no se ejecuta nada.")}</Step>
            <Step title={tr("El dueño")} last>
              {tr("Ve el costo y la fecha en que llega la plata, y recién ahí decide si la confirma.")}
            </Step>
          </ol>
        </Section>

        <Section title={tr("Las piezas")}>
          <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {PARTS.map((p) => (
              <div key={p.name} className="border-t-2 border-ink pt-3">
                <h3 className="font-semibold">{tr(p.name)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-muted">{tr(p.text)}</p>
                <a href={file(p.path)} target="_blank" rel="noopener" className="mt-2 inline-block font-mono text-xs text-accent underline-offset-2 hover:underline">
                  {tr(p.path)}
                </a>
              </div>
            ))}
          </div>
        </Section>

        <Section title={tr("Decisiones que tomamos")}>
          <dl className="flex flex-col divide-y divide-line border-y border-line">
            {DECISIONS.map((d) => (
              <div key={d.title} className="grid gap-1 py-5 md:grid-cols-[18rem_1fr] md:gap-8">
                <dt className="font-semibold">{tr(d.title)}</dt>
                <dd className="text-sm leading-relaxed text-ink-muted">{tr(d.text)}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title={tr("Seguridad")}>
          <ul className="grid gap-x-10 gap-y-3 text-sm leading-relaxed sm:grid-cols-2">
            {SECURITY.map((s) => (
              <li key={s} className="flex gap-2.5">
                <Icon name="shield" className="mt-0.5 size-4 text-emerald-600" />
                {tr(s)}
              </li>
            ))}
          </ul>
        </Section>

        <Section title={tr("Cómo lo probamos")} intro={tr("Cada cambio pasa por tests del motor, control de tipos, lint y un recorrido completo en un navegador real antes de publicarse.")}>
          <ul className="flex flex-wrap gap-2">
            {STACK.map((s) => (
              <li key={s} className="rounded-full border border-line bg-surface px-3 py-1 text-sm">
                {tr(s)}
              </li>
            ))}
          </ul>
        </Section>

        <footer className="border-t border-line pt-6 text-sm leading-relaxed text-ink-muted">
          <p>{tr("Equipo Bearish & Chill: Tomas Nobile, Emiliano French y Julián Castellana.")}</p>
          <p>{tr("Es un prototipo de hackathon. No es asesoramiento financiero.")}</p>
        </footer>
      </main>
    </div>
  );
}

function Section({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-2xl font-semibold tracking-tight">{tr(title)}</h2>
      {intro && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">{tr(intro)}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Step({ title, last, children }: { title: string; last?: boolean; children: ReactNode }) {
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {!last && <span aria-hidden className="absolute top-4 bottom-0 left-[7px] w-px bg-silver" />}
      <span aria-hidden className={last ? "mt-1 size-[15px] shrink-0 rounded-full bg-emerald-500" : "mt-1 size-[15px] shrink-0 rounded-full border-[3px] border-accent bg-surface"} />
      <div>
        <h3 className="text-sm font-semibold">{tr(title)}</h3>
        <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-ink-muted">{children}</p>
      </div>
    </li>
  );
}

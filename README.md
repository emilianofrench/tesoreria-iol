<div align="center">

# 🎩 TesorerIA

### El tesorero con IA para PyMEs, conectado a tu cuenta de IOL

**La IA propone y explica · el código calcula · el dueño aprueba**

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-Haiku%205.5-D97757?logo=anthropic&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-IOL-6A2BB8)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
[![CI](https://github.com/emilianofrench/tesoreria-iol/actions/workflows/ci.yml/badge.svg)](https://github.com/emilianofrench/tesoreria-iol/actions/workflows/ci.yml)

*Hecho en el **HackaIOL** (ITBA × IOL Inversiones) por el equipo **Bearish & Chill** 🐻☕: **2.º puesto** 🥈*

### 👉 [Probá la demo en vivo](https://tesoreria-iol.vercel.app) · [English version](https://tesoreria-iol.vercel.app/en)

<sub>Tocá **Ver el recorrido** y mirá el guion completo en piloto automático, o **Ver la demo completa** para probarlo vos.</sub>

<img src="docs/img/recorrido.gif" alt="Recorrido automático de TesorerIA: carga de datos, plan, escalera de cauciones, imprevisto y cobranza atrasada" width="860">

</div>

---

## 💡 El problema

Una PyME tiene la caja parada en la cuenta corriente mientras la inflación se la come… o la
invierte y después no llega a pagar los sueldos. Gestionar la tesorería bien requiere tiempo,
conocimiento y un Excel que nadie quiere mantener.

## ✨ La solución

**TesorerIA** es un tesorero virtual que conversa con el dueño de la PyME. Le subís tu **flujo
de caja** y tu **calendario de pagos**, definís tu **política de tesorería**, y TesorerIA:

1. 🧱 **Arma un plan en tres capas**
   - **Liquidez operativa:** un colchón de N días de gasto, en efectivo o en un FCI money market.
   - **Reserva:** una *escalera de cauciones* donde cada una vence **al menos un día hábil antes** del pago que cubre.
   - **Excedente:** lo que sobra, invertido a mayor plazo (caución, FCI o bonos/LECAP).
2. 📈 **Proyecta el rendimiento** a 3, 6 y 12 meses en tres escenarios (pesimista, base y optimista). *Estimación, no garantía.*
3. 🟣 **Opera en IOL de verdad** a través del MCP oficial: valida, muestra costos y liquidación, y genera el **link de confirmación de un solo uso** de IOL.
4. 🛡️ **Hace de guardián de liquidez:** ¿apareció un pago imprevisto? Recalcula y propone la fuente más barata para cubrirlo (efectivo T0 → rescate de FCI), **sin romper nunca una caución**.
5. ⏳ **"¿Y si me pagan tarde?":** corre una cobranza del calendario N días y mira, día por día, si la caja aguanta hasta que entre; si no, propone rescatar el FCI justo antes del primer día corto.
6. 📄 **Exporta el plan a PDF** para mandárselo al contador o al socio.
7. ✍️ **Carga pagos sin Excel:** en una tabla o escribiéndole al chat (*"agregá alquiler, 2 millones, todos los 5"*). Lo lee el código, sin LLM, y no guarda nada hasta que lo revisás.
8. 📅 **Lleva los vencimientos a tu calendario** (Google Calendar, Outlook o el teléfono) en un archivo `.ics`.
9. 🧮 **["¿Cuánto pierde tu caja parada?"](https://tesoreria-iol.vercel.app/calculadora):** calculadora con tasas reales, al lado del tesorero. No guarda los montos y pasa el saldo al tesorero para armar el plan.
10. 🎚️ **Compara escenarios:** *"¿y si vendo 20 % menos?"*. Movés ventas, gastos y colchón, y ves el antes y el después sin tocar tu plan.
11. 🌎 **Habla español e inglés:** la app, el chat, los montos y las fechas. Se cambia con el botón ES/EN o entrando por [`/en`](https://tesoreria-iol.vercel.app/en).
12. 🔊 **Voz opcional:** arranca apagada.
13. 🌙 **Dos estilos:** claro en gris y violeta, u oscuro en negro y dorado, con un cielo de estrellas. Se cambia con un ícono y el navegador lo recuerda.

¿Cómo funciona por dentro? Está explicado en [Cómo está hecho](https://tesoreria-iol.vercel.app/como-esta-hecho).

Todo con un **tesorero animado** que saluda al entrar, te habla, festeja cuando se ejecuta una operación y se pone
serio cuando hay un imprevisto. Si tenés activado "reducir movimiento", cambia la pose sin animarse.

---

## 📸 Capturas

| Chat con el tesorero | Plan de tesorería |
|---|---|
| <img src="docs/img/chat.png" alt="Chat: cobranza atrasada cubierta, cauciones que no se tocan" width="420"> | <img src="docs/img/plan.png" alt="Plan: días cubiertos y las tres capas" width="420"> |
| **Informe en PDF** | **En el celular** |
| <img src="docs/img/informe.png" alt="Informe del plan para imprimir o guardar como PDF" width="420"> | <img src="docs/img/mobile.png" alt="Chat en el celular" width="200"> |
| **Calculadora de caja parada** | |
| <img src="docs/img/calculadora.png" alt="Calculadora: cuánto deja de ganar la plata quieta por día, mes y año" width="420"> | |

---

## 🎬 Demo en 3 minutos

| # | Paso | Qué pasa |
|---|---|---|
| 1 | **Onboarding** | "Distribuidora del Sur SRL", $120 M de caja, 45 días de colchón, caución + FCI + bonos |
| 2 | **Datos** | Subimos el calendario y el flujo (o "Usar datos de ejemplo"). Si las columnas tienen otros nombres, Claude propone el mapeo |
| 3 | **Análisis** | Saldo diario a 90 días con el aguinaldo, los sueldos y los proveedores marcados |
| 4 | **Plan** | Días de gasto cubiertos, las tres capas, el Gantt de la escalera de cauciones, la proyección y la explicación de Claude |
| 5 | **Operar** | Preparar → `validate_caucion` → Confirmar en IOL → Verificar estado ✅ |
| 6 | **Guardián** | *"El lunes hay que pagar $5 M"* → rescate del FCI que llega a tiempo, y las cauciones no se tocan |
| 7 | **Cobranza atrasada** | *"¿Y si un cliente me paga 15 días tarde?"* → ¿aguanta la caja hasta que entre? |
| 8 | **Chat** | *"¿Y si el 20/12 tengo que pagar $8 M?"* |
| 9 | **PDF** | "Descargar el plan en PDF": informe A4 con capas, escalera, pagos y proyección |

En la demo pública todo eso lo hace solo el botón **Ver el recorrido** (se frena cuando querés).

---

## 🏗️ Arquitectura

```
              navegador: chat con avatar 3D · panel · informe PDF
                                   │
┌──────────────────────────────────▼──────────────────────────────────┐
│ proxy.ts: sesión por visitante (cookie httpOnly)                    │
│ y límite de 40 escrituras por minuto e IP                           │
└──────────────────────────────────┬──────────────────────────────────┘
┌──────────────────────────────────▼──────────────────────────────────┐
│ Route handlers app/api/*                                            │
│ onboarding · upload · plan · operations · guardian · chat           │
└─────┬────────────────┬──────────────────┬─────────────────┬─────────┘
      │                │                  │                 │
┌─────▼──────┐ ┌───────▼────────┐ ┌───────▼───────┐ ┌───────▼────────┐
│ Motor puro │ │ Adaptador IOL  │ │ Claude Haiku  │ │ Supabase       │
│ lib/engine │ │ live · mock    │ │ mapeo, expli- │ │ kv_store       │
│ determinís-│ │ tope · DDJJ ·  │ │ cación, chat  │ │ audit_log      │
│ tico, con  │ │ auditoría      │ │ solo lectura; │ │ usage_counters │
│ tests      │ │                │ │ tope de gasto │ │                │
└────────────┘ └──┬──────────┬──┘ │ y por IP      │ └───────▲────────┘
                  │          │    └───────────────┘         │
       ┌──────────▼───────┐ ┌▼─────────────────┐   cron diario de Vercel
       │ MCP de IOL       │ │ ArgentinaDatos   │   (borra sesiones viejas)
       │ HTTP + OAuth     │ │ tasas de refe-   │
       │                  │ │ rencia (mock)    │
       └──────────────────┘ └──────────────────┘
```

| Pieza | Dónde |
|---|---|
| Motor (cashflow, días hábiles, plan, proyección, guardián, cobranza atrasada, bonos) | `lib/engine/` |
| Adaptador IOL: real, simulado, capa de seguridad y tasas de referencia | `lib/iol/` |
| OAuth con IOL (registro dinámico + PKCE, cookie cifrada) | `lib/iol/oauth.ts` |
| Lógica del servidor, Claude y sus límites | `lib/server/` |
| Persistencia: Supabase (PostgREST) o archivos en `data/` si no hay Supabase | `lib/server/store.ts`, `supabase/` |
| Sesión por visitante y límite por IP | `proxy.ts` |
| Endpoints | `app/api/**/route.ts` |
| Chat con el tesorero y avatar 3D (three.js) | `components/chat/` |
| Informe para PDF | `app/informe/` |
| Calculadora de caja parada | `components/calculator/`, `app/calculadora/`, `lib/engine/idle-cash.ts` |
| Inglés: diccionario y traducción | `lib/i18n/` |
| Pruebas en el navegador | `e2e/` |
| Contratos front ↔ back | `docs/contracts/` |

### Stack

**Next.js 16** (App Router) · **React 19** · **TypeScript** estricto · **Tailwind 4** ·
**Recharts** · **three.js** · **@modelcontextprotocol/sdk** · **@anthropic-ai/sdk** ·
**Supabase** · **Vercel** (Analytics y Cron) · **SheetJS** · **Zod** · **Vitest** · **Playwright** · **GitHub Actions**

---

## 🔐 Seguridad primero

Movemos plata real, así que estas reglas no se negocian:

- 🖱️ **Ninguna operación sin un clic explícito** y siempre después de un `validate_*` exitoso.
- 🔗 La cuenta de IOL trabaja en modo **"Confirmar operaciones"**: cada orden se ejecuta solo desde el link oficial de un solo uso.
- 🧮 **Tope duro por operación** (`MAX_OPERATION_ARS`) validado en el servidor.
- 📜 **Nunca** se acepta una declaración jurada automáticamente: se muestra el texto y se frena.
- 🔑 El token y las claves viven solo en el servidor (cookie httpOnly cifrada); nunca se loguean.
- 🗂️ Cada propuesta, validación, envío y resultado queda en el registro de auditoría (Supabase o `data/audit-log.jsonl`), visible en `/audit`.
- 🤖 **Claude no calcula montos, fechas, tasas ni plazos.** Los calcula el motor y Claude los explica.
- 🧯 **Demo pública acotada:** IOL simulado, estado separado por visitante, límite de escrituras por IP y Claude con tope diario de gasto y de preguntas por IP (pasado el tope, sigue con plantillas).

> ⚠️ TesorerIA es un prototipo de hackathon. **No constituye asesoramiento financiero.**

---

## 🚀 Cómo correrlo

```bash
npm install
```

### Modo simulado (sin cuenta de IOL)

```bash
npm run dev:mock        # http://localhost:3000
```

En PowerShell: `$env:IOL_MOCK="true"; npx next dev`

### Con una cuenta real de IOL

Crear `.env.local` (ver `.env.example`; **nunca** commitearlo):

```bash
IOL_MOCK=false
MAX_OPERATION_ARS=3000
SESSION_SECRET=<openssl rand -base64 32>
ANTHROPIC_API_KEY=        # opcional: sin clave, plantillas y respuestas armadas
```

```bash
npm run dev
```

y tocar **Conectar con IOL** en el chat: login oficial de IOL y listo.

### Con Supabase (como la demo pública)

Sin Supabase el estado se guarda en `data/` (sirve en local, no en Vercel, que es de solo lectura).

1. Crear un proyecto en Supabase (o con la integración de Vercel) y correr en el SQL Editor
   `supabase/schema.sql` y después `supabase/002_counters.sql`.
2. Variables (en `.env.local` o en Vercel, **solo del servidor**):

```bash
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...   # nunca con prefijo NEXT_PUBLIC_
IOL_MOCK=true                   # demo pública: IOL simulado
CRON_SECRET=...                 # protege /api/cron/cleanup (cron diario de vercel.json)
STATS_TOKEN=...                 # embudo de la demo: /api/stats?token=...
# Claude (opcional) con límites
ANTHROPIC_API_KEY=...
CLAUDE_MODEL=claude-haiku-5-5
CLAUDE_DAILY_BUDGET_USD=1
CLAUDE_MAX_CALLS_PER_IP=15
```

Cada visitante recibe su propia sesión (cookie `tsid`); el cron borra las que llevan 7 días sin uso.

### Otros comandos

```bash
npm test               # vitest: motor, guardián, adaptador IOL, contadores y cliente de la API
npm run build && npm run test:e2e   # Playwright (con Edge instalado: PW_CHANNEL=msedge)
npm run typecheck      # next typegen && tsc --noEmit
npm run lint           # eslint (lo corre también la CI en cada push y PR)
npm run list-tools     # descubre las herramientas del MCP de IOL → docs/iol-tools.md
```

Los datos de ejemplo están en `data/samples/` y los Excel de la demo en `docs/demo/`.

---

## 📂 Formatos de entrada

**Calendario de pagos** (`.xlsx` o `.csv`)

| fecha | concepto | monto | tipo | recurrencia |
|---|---|---|---|---|
| 2026-12-18 | Aguinaldo | 9500000 | egreso | unica |
| 2027-01-02 | Sueldos | 11000000 | egreso | mensual |
| 2027-01-15 | Cobranza cliente A | 8000000 | ingreso | mensual |

**Flujo de caja** (`.xlsx`): una fila por mes con `mes`, `ingresos` y una columna por categoría de
gasto (`sueldos`, `proveedores`, `impuestos`, `alquiler`, `otros`). ¿Tus columnas se llaman distinto?
Claude propone el mapeo y vos lo confirmás.

---

## 👥 Equipo Bearish & Chill 🐻☕

| | Integrante | Rol |
|---|---|---|
| 🧑‍💻 | **Tomas Nobile** | Product Owner & Fullstack Engineer |
| 🛡️ | **Emiliano French** | DevSecOps & AI Engineer |
| 🎯 | **Julián Castellana** | Product Owner |

<div align="center">

*Hecho con ☕, cauciones y mucho chill en el HackaIOL · ITBA × IOL Inversiones · Diciembre 2026*

</div>

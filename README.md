<div align="center">

# 🎩 TesorerIA

### El tesorero con IA para PyMEs, conectado a tu cuenta de IOL

**La IA propone y explica · el código calcula · el dueño aprueba**

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-Sonnet%205.5-D97757?logo=anthropic&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-IOL-6A2BB8)
![Tests](https://img.shields.io/badge/tests-vitest-6E9F18?logo=vitest&logoColor=white)

*Hecho en el **HackaIOL** (ITBA × IOL Inversiones) por el equipo **Bearish & Chill** 🐻☕*

### 👉 [Probá la demo en vivo](https://laboratory-footage-department-collectables.trycloudflare.com/)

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

Todo con un **tesorero animado** que te habla, festeja cuando se ejecuta una operación y se pone
serio cuando hay un imprevisto.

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
| 7 | **Chat** | *"¿Y si el 20/12 tengo que pagar $8 M?"* |

---

## 🏗️ Arquitectura

```
┌──────────────────────────────┐
│  Front (Next.js + Tailwind)  │  chat con avatar · plan · Gantt · operar · guardián
└──────────────┬───────────────┘
               │ fetch
┌──────────────▼───────────────┐
│   Route handlers app/api/*   │  onboarding · upload · analysis · plan · operations · guardian · chat
└───┬──────────────┬───────────┘
    │              │
┌───▼────────┐ ┌───▼──────────────────────┐ ┌─────────────────────────┐
│ Motor puro │ │ Adaptador IOL (withSafety)│ │ Claude                  │
│ lib/engine │ │ live (MCP) · mock         │ │ mapeo de columnas,      │
│ determinís-│ │ tope · audit-log · DDJJ   │ │ explicaciones, chat     │
│ tico + tests│└───┬──────────────────────┘ │ (nunca calcula números) │
└────────────┘     │ Streamable HTTP + OAuth └─────────────────────────┘
               ┌───▼─────────────────────┐
               │ MCP de IOL              │
               │ mcp.invertironline.com  │
               └─────────────────────────┘
```

| Pieza | Dónde |
|---|---|
| Motor (cashflow, días hábiles, plan, proyección, guardián, bonos) | `lib/engine/` |
| Adaptador IOL: real, simulado y capa de seguridad | `lib/iol/` |
| OAuth con IOL (registro dinámico + PKCE, cookie cifrada) | `lib/iol/oauth.ts` |
| Lógica del servidor y Claude | `lib/server/` |
| Endpoints | `app/api/**/route.ts` |
| Chat con el tesorero y avatar en video | `components/chat/`, `components/avatar/` |
| Estudio de animación del avatar | `app/estudio/` |
| Contratos front ↔ back | `docs/contracts/` |

### Stack

**Next.js 16** (App Router) · **React 19** · **TypeScript** estricto · **Tailwind 4** ·
**Recharts** · **three.js** · **@modelcontextprotocol/sdk** · **@anthropic-ai/sdk** y
**Claude Agent SDK** · **SheetJS** · **Zod** · **Vitest**

---

## 🔐 Seguridad primero

Movemos plata real, así que estas reglas no se negocian:

- 🖱️ **Ninguna operación sin un clic explícito** y siempre después de un `validate_*` exitoso.
- 🔗 La cuenta de IOL trabaja en modo **"Confirmar operaciones"**: cada orden se ejecuta solo desde el link oficial de un solo uso.
- 🧮 **Tope duro por operación** (`MAX_OPERATION_ARS`) validado en el servidor.
- 📜 **Nunca** se acepta una declaración jurada automáticamente: se muestra el texto y se frena.
- 🔑 El token y las claves viven solo en el servidor (cookie httpOnly cifrada); nunca se loguean.
- 🗂️ Cada propuesta, validación, envío y resultado queda en `data/audit-log.jsonl`, visible en `/audit`.
- 🤖 **Claude no calcula montos, fechas, tasas ni plazos.** Los calcula el motor y Claude los explica.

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
ANTHROPIC_API_KEY=        # opcional: sin clave usa el Claude Code logueado en la máquina
```

```bash
npm run dev
```

y tocar **Conectar con IOL** en el chat: login oficial de IOL y listo.

### Otros comandos

```bash
npm test               # vitest: motor, adaptador IOL, cliente de la API y avatar
npm run typecheck      # next typegen && tsc --noEmit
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

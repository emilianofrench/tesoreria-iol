# Estado del proyecto y traspaso (12/12, tarde)

**Leer esto primero si arrancás un chat nuevo.** Resume qué está hecho, cómo se corre y qué
falta. El detalle está en los otros archivos de `docs/`.

## TL;DR

- **El backend está completo** (P0, P1 y P2), con 48 tests en verde y subido a `main`.
- **La demo es 100 % simulada:** `npm run dev:mock`, con plata ficticia y sin tocar la cuenta real de IOL.
- **El front está completo** (F-3 a F-14): todas las páginas de P0, P1 y P2, probadas contra `npm run dev:mock` recorriendo el guion de punta a punta en Chromium.
- **Los contratos** son `docs/contracts/types.ts`, que se copia a `lib/contracts.ts`, y `docs/contracts/api.md`.

## Cómo correrlo

```bash
npm install
npm run dev:mock          # backend real con IOL simulado → http://localhost:3000
npm test                  # vitest (motor, adaptador, api-client)
npm run typecheck         # next typegen && tsc
```

Para maquetar sin backend: `NEXT_PUBLIC_USE_SAMPLES=true npm run dev`. El front responde con
`data/samples/api/*.json` (ver `lib/api-samples.ts`).

Variables (`.env.example`). En modo simulado ninguna es obligatoria:
- `ANTHROPIC_API_KEY`: activa la explicación del plan, el mapeo de columnas y el chat. Sin la
  clave, la explicación y el mapeo usan una plantilla y reglas fijas, y el chat devuelve 422 `MISSING_DATA`.
- `IOL_MOCK=true` ya viene puesto en `npm run dev:mock`. En mock, `MAX_OPERATION_ARS` vale 150.000 por defecto.

Para probar el flujo completo por `curl` contra el backend:

```bash
B=localhost:3000/api
curl -X PUT $B/onboarding -H 'content-type: application/json' -d '{"company":{"name":"Distribuidora del Sur SRL","declaredCash":120000000},"policy":{"cushionDays":45,"allowedInstruments":["efectivo","caucion","fci_mm","bono"],"maxCaucionDays":30,"maxPerOperation":150000,"fciMoneyMarketAsset":"PRCPPEB","fciEstimatedTna":0.28,"scenarioMargin":0.05}}'
curl -F file=@data/samples/calendario.xlsx $B/upload/calendar
curl -F file=@data/samples/flujo.xlsx $B/upload/flow
curl $B/analysis
curl -X POST $B/plan
curl -X POST $B/operations/op-s1/prepare      # → confirmation.url = /api/mock/confirmar/...
curl -X POST $B/operations/op-s1/check        # → executed (mock)
curl -X POST $B/guardian -H 'content-type: application/json' -d '{"amount":5000000,"date":"2026-12-14"}'
curl $B/bonds
```

El estado se guarda en `data/*.json` (está en `.gitignore`). Para empezar de cero, borrá
`data/onboarding.json`, `calendar.json`, `flow.json`, `plan.json`, `operations.json` y `audit-log.jsonl`.

## Backend: qué hay

| Pieza | Dónde |
|---|---|
| Adaptador IOL: real, mock y `withSafety` (tope, mínimo de caución, audit) | `lib/iol/` (entrada: `getIol()` en `lib/iol/index.ts`) |
| Motor puro y testeado | `lib/engine/` (`businessDays`, `calendar`, `flow`, `cashflow`, `plan`, `projection`, `guardian`, `bonds`) |
| Lógica del servidor | `lib/server/` (`domain`, `operations`, `claude`, `chat`, `bonds`, `store`, `http`, `sheet`) |
| Endpoints | `app/api/**/route.ts`: los 19 de `docs/contracts/api.md` |
| Confirmación simulada de IOL | `app/api/mock/confirmar/[kind]/[id]` (HTML, solo con mock) |
| Feriados | argentinadatos, con respaldo en `data/feriados.json` |
| Fixtures reales de IOL | `data/fixtures/`, copia en `docs/fixtures-iol/` |

Decisiones del motor que el front tiene que conocer:
- `plan.operations` trae **como máximo 3** operaciones para hoy: el colchón en FCI, la primera
  caución y el excedente. Cada una va por `min(monto, tope)`; si se recorta, la sugerencia
  dice `SPLIT_BY_LIMIT` y lo explica en `reasonText`.
- Los pagos a más de `maxCaucionDays` van en una sola caución que se renueva.
- Hoy es sábado: `startDate` es el lunes 14/12 y aparece un warning "Hoy no es día hábil".
- En mock, `validate_*` devuelve siempre el flujo de confirmación: `status: "awaiting_confirmation"` con `confirmation.url`.
  Un clic en "Verificar estado" pasa la operación a `executed`. "Enviar a IOL" en ese estado no hace nada; el front abre el link.
- El guardián crea una operación `fci_redemption` (con `source: "guardian"`) que aparece en `/api/operations`.

Lo que **no** se probó contra el servicio real:
- La conexión real al MCP de IOL desde Node, porque no hay token y la demo no lo necesita.
- Las llamadas a Claude, porque no hay clave. Cuando se cargue `ANTHROPIC_API_KEY`, probar una vez la explicación, el mapeo (`flujo-columnas-raras.xlsx`) y el chat.

## Front: qué hay

**La vista principal es un chat (`/`)** con un tesorero animado en 3D (`components/chat/TreasurerAvatar.tsx`,
three.js procedural: parpadea, sigue el mouse y mueve la boca mientras "habla"). No tiene sidebar. Arriba del
input hay botones según la etapa: onboarding → datos → plan → listo (`components/chat/ChatApp.tsx`).
- Los botones llaman a los mismos endpoints y el tesorero responde con texto armado por código más una tarjeta
  (plan, Gantt, operaciones, guardián, letras…). Las operaciones siguen con Preparar + modal + link de IOL.
- El texto libre: un imprevisto con monto ("el lunes hay que pagar $5 M") va directo al guardián. El resto va a
  `POST /api/chat` si hay `ANTHROPIC_API_KEY` y, si no, a las reglas de `components/chat/intents.ts` (con tests).
- Las páginas de detalle siguen en el grupo `app/(panel)` con la sidebar, con las mismas URLs ("Ver el panel completo").

| Página | Qué muestra |
|---|---|
| `/` | Redirige a `/onboarding` (sin onboarding) o a `/plan` |
| `/onboarding` | Wizard: empresa, conexión IOL (modo y saldo), política |
| `/datos` | Dropzones, "Usar datos de ejemplo", vista previa con errores y el modal de mapeo ("Probar con columnas con otros nombres" sube `flujo-columnas-raras.xlsx`) |
| `/analisis` | KPIs, saldo diario con los egresos grandes, movimientos y gasto por categoría → "Armar plan" |
| `/plan` | Días cubiertos, tres capas, Gantt de la escalera (hover = pagos que cubre), sugerencias, proyección, explicación y letras |
| `/operar` | Preparar (con modal) → Confirmar en IOL (link + cuenta regresiva) → Verificar estado. `?op=<id>` resalta una operación |
| `/guardian` | Imprevisto → semáforo, acciones, cauciones que no se tocan, "Preparar rescate" → `/operar?op=…` |
| `/chat` | Chat de solo lectura; sin `ANTHROPIC_API_KEY` muestra un aviso |
| `/audit` | Registro con el detalle de parámetros y respuesta |

Piezas compartidas nuevas: `lib/use-api.ts`, `components/ui/Modal.tsx`, `components/ui/Disclaimer.tsx`,
`components/app/*` (`FlowSteps`, `MissingData`, `Markdown`). El cliente suma `getBonds()` y `chat()`.

Fix de back hecho desde el front: el rescate del guardián no se podía preparar en mock (faltaba
`quantity`); ver `app/api/guardian/route.ts` y la nota en `docs/contracts/api.md`.

## Ejecución real desde Claude (decisión 12/12)

La app queda 100 % simulada (`/api/mock/confirmar/...`). La operación **real** se muestra en vivo desde Claude
(claude.ai) con el conector de IOL, después del paso 5 del guion. No usa la app ni el token.

Antes de la demo: que la cuenta siga en modo **Confirmar operaciones** y ensayar los prompts una vez, porque no
sabemos si IOL valida en fin de semana ni cuál es el mínimo del FCI. Sin plata nueva, el saldo alcanza solo para un
FCI chico: la caución pide $100.000 como mínimo.

Prompts, en este orden:
1. "¿En qué modo está mi cuenta de IOL y cuánto saldo tengo disponible en pesos?" (`get_access_mode`, `get_balance`)
2. "Validá una suscripción de $1.000 al FCI PRCPPEB y mostrame costos y fecha de liquidación, sin ejecutar nada." (`validate_fci_subscription`)
3. "Dale, generame el link de confirmación." (`subscribe_fci`: en modo Confirmar devuelve un link de IOL de un solo uso)
4. Abrir el link y confirmar en la página de IOL.
5. "¿Se ejecutó? Fijate en mis movimientos de hoy." (`get_activities` / `get_order_status`)

Frase para el jurado: "La app hace exactamente esto, con las mismas herramientas del MCP; para la demo la corremos
simulada porque el plan usa la caja ficticia de la PyME".

## Guion de la demo (simulada)

1. **Onboarding:** Distribuidora del Sur SRL, $120 M de caja declarada, 45 días de colchón y caución, FCI y bonos habilitados.
2. **Datos:** "Usar datos de ejemplo", con el calendario y el flujo. También se puede mostrar el mapeo con `flujo-columnas-raras.xlsx`.
3. **Análisis:** el saldo a 90 días, con el aguinaldo, los sueldos y los proveedores marcados.
4. **Plan:** 156 días cubiertos, las tres capas, la escalera de cauciones hasta cada pago, la proyección, la explicación y las alternativas con LECAP.
5. **Operar:** Preparar la caución → "Confirmar en IOL" (abre la página simulada) → Verificar estado → ejecutada.
6. **Guardián:** "el lunes hay que pagar $5 M" → rescate del FCI, que llega a tiempo, y las cauciones no se tocan.
7. **Chat** (si hay clave): "¿Y si el 20/12 tengo que pagar $8 M?".

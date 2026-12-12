# Estado del proyecto y traspaso (12/12, tarde)

**Leer esto primero si arrancás un chat nuevo.** Resume qué está hecho, cómo se corre y qué
falta. El detalle está en los otros archivos de `docs/`.

## TL;DR

- **El backend está completo** (P0, P1 y P2), con 48 tests en verde y subido a `main`.
- **La demo es 100 % simulada:** `npm run dev:mock`, con plata ficticia y sin tocar la cuenta real de IOL.
- **Falta el front:** de las páginas no hay ninguna hecha. El compañero de front dejó el design system, la sidebar, el cliente de API y el modo samples, y se fue. Las páginas se hacen en un chat nuevo.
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

## Front: qué hay y qué falta

Hecho por el compañero de front antes de irse. El resto del front queda para el próximo chat:
- F-1, el design system: `components/ui/*`, `components/layout/*` y `/ui` para verlo.
- F-2, `lib/api-client.ts` (una función por endpoint), `lib/api-samples.ts` (modo samples) y los toasts.
- La sidebar con los módulos (`components/layout/nav.ts`).

Pendiente, en orden de prioridad (detalle en `tasks.md` y `flujo.md`):
1. **F-3 `/onboarding`**, **F-4 `/datos`**, **F-5 `/analisis`**, **F-6 `/plan`** y **F-7 `/operar`** (P0).
2. **F-8 `/guardian`**, **F-9** el modal de mapeo, **F-10** la proyección, **F-11** la explicación y **F-12 `/audit`** (P1).
3. **F-13** bonos en `/plan` y **F-14 `/chat`** (P2). Para estos dos hay que:
   - agregar `getBonds()` y `chat(messages)` a `lib/api-client.ts`;
   - agregar los casos en `lib/api-samples.ts` (`data/samples/api/bonds.json` y `chat.json`);
   - sumar `/chat` a `components/layout/nav.ts`.
4. **I-1:** pasar a la API real (`npm run dev:mock` sin `NEXT_PUBLIC_USE_SAMPLES`) y recorrer el guion.

Ojo con los samples: los JSON que se generaron al principio (`plan.json`, `market.json`, etc.)
traen tasas de 29 % a 32 %. El mock ahora usa de 23 % a 25 %. Solo cambian los números, no la forma.

## Guion de la demo (simulada)

1. **Onboarding:** Distribuidora del Sur SRL, $120 M de caja declarada, 45 días de colchón y caución, FCI y bonos habilitados.
2. **Datos:** "Usar datos de ejemplo", con el calendario y el flujo. También se puede mostrar el mapeo con `flujo-columnas-raras.xlsx`.
3. **Análisis:** el saldo a 90 días, con el aguinaldo, los sueldos y los proveedores marcados.
4. **Plan:** 156 días cubiertos, las tres capas, la escalera de cauciones hasta cada pago, la proyección, la explicación y las alternativas con LECAP.
5. **Operar:** Preparar la caución → "Confirmar en IOL" (abre la página simulada) → Verificar estado → ejecutada.
6. **Guardián:** "el lunes hay que pagar $5 M" → rescate del FCI, que llega a tiempo, y las cauciones no se tocan.
7. **Chat** (si hay clave): "¿Y si el 20/12 tengo que pagar $8 M?".

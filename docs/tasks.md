# Tareas

Dos personas: **F = Front** (UI en Next, páginas y gráficos) y **B = Back/MCP** (adaptador
IOL, motor, route handlers y Claude). Se coordinan **solo a través de `docs/contracts/`**.

Formato: `[ ]` pendiente, `[~]` en curso, `[x]` hecho. Cada tarea tiene un criterio de
"hecho" verificable. Cuando una tarea depende de otra, se indica con →.

## Hito 0 · Arranque (12:40–13:15), los dos

- [x] **F-0 · Scaffold** (el primero en hacerlo hace push y el otro hace pull):
      `create-next-app` (TS, App Router, Tailwind, ESLint), más `recharts`, `xlsx`,
      `@modelcontextprotocol/sdk`, `@anthropic-ai/sdk`, `zod`, `vitest`, y los scripts
      `npm run dev/test/typecheck`. Agregar `.env.local` y `data/*.json` a `.gitignore`.
      *Hecho:* `npm run dev` levanta y `npm run test` corre vacío.
- [x] **B-0 · Contratos en el código:** copiar `docs/contracts/types.ts` a
      `lib/contracts.ts`. Crear `data/samples/api/*.json` con una respuesta de ejemplo
      por endpoint (`iol-status`, `market`, `onboarding`, `analysis`, `plan`,
      `operations`, `guardian`), coherentes con la Distribuidora del Sur.
      *Hecho:* F puede maquetar todo sin backend. **Bloquea a F-2 en adelante; prioridad máxima.**
- [x] **HUMANO · Cuenta IOL:** decidido: demo 100 % simulada (`npm run dev:mock`), ver `README.md`. Lo que sigue aplica solo a una cuenta real: (1) pasar la cuenta a **Confirmar operaciones**; (2) decidir
      si se depositan ≥ $100.000 para la caución real (mínimo de IOL) y subir
      `MAX_OPERATION_ARS`; si no, la operación real es un FCI money market. Ver los hallazgos en `README.md`.

---

## Back / MCP (B)

### P0 (hasta las 16:00)
- [~] **B-1 · Descubrimiento MCP** (código listo; falta correrlo con `IOL_MCP_TOKEN`) → F-0. `lib/iol/client.ts` y `scripts/list-tools.ts`
      que guarda `listTools()` en `docs/iol-tools.generated.md`. Completar los
      **pendientes** de `docs/iol-tools.md`: la forma de `positions[]`, `get_activities`, el
      valor de modo "confirm" y la unidad de `rate`. Guardar las respuestas reales en
      `docs/fixtures-iol/*.json` (sin datos de la cuenta).
      *Hecho:* `npx tsx scripts/list-tools.ts` imprime la lista y `get_balance` funciona desde Node.
      **13:15: si no funciona → plan B (`IOL_MOCK=true`).**
- [x] **B-2 · Adaptador + mock** → B-1. `lib/iol/adapter.ts` con la interfaz `IolAdapter`:
      `getStatus`, `getBalance`, `getPortfolio`, `getCaucionQuote(days)`, `getFciFunds(type)`,
      `validateCaucion`, `validateFciSubscription`, `validateFciRedemption`,
      `placeCaucion`, `subscribeFci`, `redeemFci` y `getActivities`. Normaliza las
      respuestas a los tipos del contrato (por ejemplo, `due_date` → `IsoDate`). `lib/iol/mock.ts` usa
      `docs/fixtures-iol/` (copiadas a `data/fixtures/`). Tope duro `MAX_OPERATION_ARS` y
      mínimo de IOL **dentro del adaptador**. El audit log va en `lib/audit.ts`. Nunca se loguea el token.
      *Hecho:* tests del adaptador con el mock y `OVER_LIMIT` probado.
- [x] **B-3 · `GET /api/iol/status` y `GET /api/market`** → B-2. Con cache de 5 minutos y fallback de TNA.
- [x] **B-4 · Motor: días hábiles y calendario** (`businessDays.ts`, `calendar.ts`).
      Feriados de argentinadatos con fallback a `data/feriados.json` (2026 y 2027). Parseo
      de xlsx/csv con errores por fila y expansión de recurrencias. Tests 7 de `engine.md`.
      Puede arrancar en paralelo a B-1.
- [x] **B-5 · Onboarding y uploads**: `GET/PUT /api/onboarding`, `/defaults`,
      `POST /api/upload/calendar` y `GET /api/samples/:name`. Crear
      `data/samples/calendario.xlsx/.csv` y `flujo.xlsx` (Distribuidora del Sur: gasto de
      unos $23 M por mes y caja de $120 M).
- [x] **B-6 · Motor: `analyze` y `GET /api/analysis`** → B-4.
- [x] **B-7 · Motor: `buildPlan` y `POST/GET /api/plan`** → B-6. Tests 1 a 6 de `engine.md`.
- [x] **B-8 · Operaciones**: `GET /api/operations`, `/prepare`, `/send` y `/check`, con la máquina de
      estados del contrato. Persistencia en `data/operations.json`. `REQUIRES_DDJJ` frena.
      *Hecho:* una caución (o FCI) real validada que devuelve el `confirmation_url`.

### P1 (hasta las 17:45)
- [x] **B-9 · Guardián**: `guardian.ts` (test 8) y `POST /api/guardian`, que crea la operación de rescate.
      Convierte pesos a cuotapartes con `get_portfolio`.
- [x] **B-10 · Flujo de caja**: `POST /api/upload/flow` y `/mapping`. Mapeo con Claude
      usando tool use (salida estructurada `ColumnMappingProposal`). Calcula `categorySummary` y `dailyAverageSpend`.
- [x] **B-11 · Proyección**: `projection.ts`, integrada en `Plan.projection`.
- [x] **B-12 · Explicación**: `POST /api/plan/explain` con `claude-sonnet-5-5`, un prompt que
      prohíbe inventar números y un fallback por plantilla.
- [x] **B-13 · `GET /api/audit`.**

### P2
- [x] B-14 · Bonos y letras: `GET /api/bonds`, con alternativas a las cauciones usando LECAP/BONCAP de la curva de tasa fija y la simulación de IOL.
- [x] B-15 · Chat "preguntale a tu tesorero": `POST /api/chat`, con 7 herramientas propias de solo lectura que funcionan también con el mock.

---

## Front (F)

Todo lo que se pueda se maqueta contra `data/samples/api/*.json` (`NEXT_PUBLIC_USE_SAMPLES=true`)
y después se cambia a la API real sin tocar componentes: `lib/api-client.ts` con una función por endpoint.

### P0 (hasta las 16:00)
- [x] **F-1 · Layout y design system** → F-0. Paleta IOL (`#6A2BB8`, `#3B1A6B`, `#EDE5F9`,
      `#F4F2F7`, `#1C1426`), Inter, componentes `Card`, `Button`, `Badge`, `Kpi`,
      `Stepper`, `MoneyText` (formato `$ 1.234.567`) y `RateText` (TNA con el badge "referencia").
      Header con `IolStatusPill` y footer con el disclaimer.
- [x] **F-2 · `lib/api-client.ts`** → B-0. Fetch tipado con `lib/contracts.ts`, el switch de
      samples y el manejo de `ApiError` (toast con `message`).
- [ ] **F-3 · `/onboarding`**: wizard de 3 pasos (ver `flujo.md`). Precarga con `/defaults`.
- [ ] **F-4 · `/datos`**: 2 dropzones, el botón "Usar datos de ejemplo", la tabla de vista previa con
      las filas con error resaltadas y el CTA "Analizar".
- [ ] **F-5 · `/analisis`**: KPIs, línea de saldo diario (Recharts) con los egresos grandes
      marcados, lista de flujos detectados y alerta de faltante.
- [ ] **F-6 · `/plan`**: días cubiertos, barra apilada de capas, **Gantt de la escalera** con
      los pagos marcados (Recharts `BarChart` horizontal con `[start, end]` y `ReferenceLine`
      por pago), tarjetas de sugerencias y warnings.
- [ ] **F-7 · `/operar`**: tarjetas con la máquina de estados (ver la tabla en `flujo.md`): Preparar →
      resultado de la validación → Confirmar en IOL (link y cuenta regresiva) → Verificar estado.
      Modal de confirmación antes de cada acción operativa.

### P1 (hasta las 17:45)
- [ ] **F-8 · `/guardian`**: formulario, semáforo, acciones ordenadas, cauciones que no se tocan y
      el botón "Preparar rescate" que lleva a `/operar`.
- [ ] **F-9 · Modal de mapeo de columnas** en `/datos` (`needs_mapping`).
- [ ] **F-10 · Proyección** en `/plan`: rango pesimista/base/optimista a 3, 6 y 12 meses, con la leyenda.
- [ ] **F-11 · Explicación de Claude** en `/plan`, con skeleton.
- [ ] **F-12 · `/audit`**: tabla simple.

### P2 (el back ya está)
- [ ] **F-13 · Bonos en `/plan`**: sección "Alternativas con letras" (`GET /api/bonds`) con ticker, vencimiento, TIR, ganancia frente a la caución (`extraGain` en verde o gris), `reasonText`, `note` y el disclaimer. Si `allowedByPolicy` es false, mostrarla atenuada con "Habilitá bonos en la política".
- [ ] **F-14 · `/chat`**: chat "Preguntale a tu tesorero" (`POST /api/chat`). Manda el historial completo y muestra el markdown de la respuesta y los `toolCalls` como chips ("consultó el plan"). Preguntas sugeridas: "¿Cuántos días tengo cubiertos?", "¿Y si mañana pago $5 M?", "¿Me conviene una LECAP?".

---

## Integración y demo

- [ ] **I-1 (16:00)** · Pasar F a la API real (`NEXT_PUBLIC_USE_SAMPLES=false`). Recorrer el flujo completo con los datos de ejemplo.
- [ ] **I-2 (17:45)** · Congelar el código. Probar con `IOL_MOCK=true` y con `false`.
- [ ] **I-3** · Ensayar el guion (CLAUDE.md) y grabar el video de respaldo. Dado que es sábado,
      **la caución real probablemente no se pueda validar hoy**: tener grabado o mostrado
      desde Claude el `confirmation_url` de una operación (FCI o caución) y usar el mock en vivo.

## Puntos de sincronización

| Hora | Qué se verifica |
|---|---|
| 13:15 | B: ¿`get_balance` desde Node? Si no, plan B. F: scaffold, layout y samples. |
| 15:00 | B: plan real con los samples. F: onboarding, datos, análisis y plan contra samples. |
| 16:00 | Integración (I-1). Fin de P0. |
| 17:45 | Freeze. |

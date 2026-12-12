# Tesorero IOL · MVP para el HackaIOL (ITBA × IOL Inversiones)

## Qué es

Un **tesorero con IA para PyMEs** conectado al MCP real de IOL. La PyME sube su
**flujo de caja (Excel)** y su **calendario de pagos**, define su **política de
tesorería**, y el sistema:

1. arma un **plan en tres capas** (liquidez operativa, reserva en una escalera de
   cauciones, inversión del excedente);
2. **proyecta** el rendimiento;
3. **ejecuta operaciones reales en IOL**, siempre con confirmación del usuario;
4. funciona como **guardián de liquidez**: nunca deja a la empresa sin plata
   para un pago.

Principio rector: **la IA propone y explica, el código calcula, el dueño
aprueba.** Ninguna cuenta (montos, fechas, tasas, plazos) la hace el LLM.

Hora límite de la demo: **sábado 12/12, 19:00**. Hay que priorizar sin piedad.

---

> **Estado actual (12/12):** el backend está completo y la demo corre 100 % simulada
> (`npm run dev:mock`). Antes de seguir, leé `docs/estado.md`: qué está hecho, cómo se corre
> y qué falta del front.

---

## Stack

- **Next.js (App Router) + TypeScript**, Tailwind y Recharts para los gráficos.
- **Backend:** route handlers de Next (`app/api/*`). No usar un servidor aparte.
- **MCP de IOL:** cliente MCP propio con `@modelcontextprotocol/sdk` (transporte
  Streamable HTTP) llamado **desde el servidor**, nunca desde el navegador.
- **Claude API:** `@anthropic-ai/sdk`, para mapear las columnas del Excel cuando
  no sean las esperadas y para redactar explicaciones. Modelo por defecto:
  `claude-sonnet-5-5`; `claude-opus-5-5` si hace falta más calidad.
- **Excel:** `xlsx` (SheetJS) para leer `.xlsx` y `.csv`.
- **Persistencia:** archivos JSON en `data/` (no hace falta base de datos).

### Variables de entorno (`.env.local`, NUNCA commitear)

```
ANTHROPIC_API_KEY=
CLAUDE_MODEL=claude-sonnet-5-5
IOL_MCP_URL=https://mcp.invertironline.com
IOL_MCP_TOKEN=                # access_token OAuth (ver "Conexión con IOL")
MAX_OPERATION_ARS=50000       # tope duro por operación en la demo
IOL_MOCK=false                # true = usar el adaptador simulado (plan B)
```

---

## Conexión con IOL (lo primero que hay que resolver)

### Datos del MCP (de la documentación técnica de IOL)

- Endpoint: `https://mcp.invertironline.com`, transporte **Streamable HTTP**.
- Autenticación: **OAuth 2.0**, con login en la página oficial de IOL. La
  documentación no publica el servidor de autorización, los scopes ni las
  redirect URIs.
- Modos: **Automático**, **Confirmar operaciones** y **Solo lectura**. El modo se
  cambia pidiéndoselo a la IA, que devuelve un link de configuración de un solo
  uso.
- **Usar la cuenta en modo "Confirmar operaciones".** En ese modo las
  herramientas de ejecución directa quedan ocultas y cada orden, caución o
  suscripción/rescate de FCI se ejecuta solo desde un **link de confirmación de
  un solo uso que vence**.

### Herramientas que vamos a usar

| Para qué | Herramienta |
|---|---|
| Saldo por plazo (T0–T3) y moneda | `get_balance` |
| Tenencias | `get_portfolio` |
| Movimientos ejecutados | `get_activities` |
| Tasas de caución (próximos 3 días hábiles) | `get_caucion_rates` |
| Tasa de caución para N días | `get_caucion_rate` |
| Catálogo de FCI | `get_fci_funds` |
| Simular sin enviar nada (costos, comisiones, liquidación) | `validate_caucion`, `validate_fci_subscription`, `validate_fci_redemption`, `validate_order` |
| Estado de una orden | `get_order_status` |
| Ejecutar (en modo Confirmar, devuelve un link) | `place_caucion`, `subscribe_fci`, `redeem_fci` |
| Bonos (P2) | `get_fixed_income_analytics`, `simulate_fixed_income_by_amount` |

**La documentación no publica los parámetros ni el formato de respuesta.** La
primera tarea es descubrirlos (ver P0-1) y documentarlos en
`docs/iol-tools.md`. No inventar parámetros: leerlos de `listTools()`.

### Cómo conseguir el token (sin implementar OAuth en la app)

1. `npx @modelcontextprotocol/inspector`
2. Transport type: **Streamable HTTP**. URL: `https://mcp.invertironline.com`
3. "Open Auth Settings" → **Quick OAuth Flow** → login en IOL.
4. Seguir "OAuth Flow Progress" hasta "Authentication complete".
5. Copiar el `access_token` en `IOL_MCP_TOKEN`.

El token vence: si empiezan a aparecer errores 401, repetir el flujo.

### Cliente MCP (`lib/iol/client.ts`)

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function iolClient() {
  const transport = new StreamableHTTPClientTransport(
    new URL(process.env.IOL_MCP_URL!),
    { requestInit: { headers: { Authorization: `Bearer ${process.env.IOL_MCP_TOKEN}` } } }
  );
  const client = new Client({ name: "tesorero-iol", version: "0.1.0" });
  await client.connect(transport);
  return client;
}
// uso: await client.callTool({ name: "get_balance", arguments: {} })
```

Envolver todo en `lib/iol/adapter.ts` con una interfaz tipada (`getBalance`,
`getCaucionRate(dias)`, `validateCaucion(...)`, `placeCaucion(...)`, etc.).
La UI y el motor **solo** hablan con el adaptador.

### Plan B (decidirlo a los 45 minutos)

Si a los 45 minutos no hay un `get_balance` real funcionando desde Node:

- Activar `IOL_MOCK=true`: `lib/iol/mock.ts` implementa la misma interfaz con
  respuestas grabadas (guardar en `data/fixtures/` las respuestas reales que se
  hayan podido obtener con el Inspector).
- Mostrar la ejecución real **en vivo desde Claude** (conector de IOL) en la
  demo, y el resto en la app.

---

## Prioridades

### P0 · Sin esto no hay demo (objetivo: 16:00)

1. **Descubrir el MCP.** Script `scripts/list-tools.ts` que conecte, haga
   `listTools()` y guarde nombres, descripciones e `inputSchema` en
   `docs/iol-tools.md`. Correrlo en modo Confirmar operaciones. Anotar **qué
   herramienta devuelve el link de confirmación** y con qué formato.
2. **Adaptador IOL** con `getBalance`, `getPortfolio`, `getCaucionRate`,
   `validateCaucion` y `placeCaucion` (más el mock con la misma interfaz).
3. **Carga del calendario de pagos** (Excel o CSV) con el formato de "Formatos de
   entrada". Validar y mostrar errores claros.
4. **Política de tesorería** en un formulario: colchón mínimo en días de gasto,
   instrumentos permitidos, plazo máximo de caución y tope por operación.
5. **Motor de liquidez** (`lib/engine/`), en TypeScript puro y con tests:
   flujo diario a 90 días, colchón y escalera de cauciones (ver "Motor").
6. **UI del plan:** saldo actual, próximos pagos, plan en tres capas (barra
   apilada) y escalera de cauciones (gráfico tipo Gantt con los pagos marcados).
7. **Ejecutar UNA caución real**, de monto chico, con confirmación: botón
   "Preparar" → `validate_caucion` muestra costos y liquidación → botón "Enviar a
   IOL" → link de confirmación → "Verificar estado" con `get_order_status` o
   `get_activities`.

### P1 · Lo que hace ganar (objetivo: 18:00)

1. **Guardián / imprevisto:** formulario "pago imprevisto de $X el día D" →
   recalcula → si falta plata, propone la fuente más barata (efectivo T0 →
   rescate de FCI; nunca cancelar una caución) → ejecutar con confirmación.
2. **FCI money market** para la capa de liquidez (`get_fci_funds`,
   `validate_fci_subscription`, `subscribe_fci`, `redeem_fci`).
3. **Proyecciones** en tres escenarios (ver "Motor").
4. **Lectura del Excel de flujo de caja:** gasto mensual promedio por categoría.
   Si las columnas no coinciden con el formato, Claude propone el mapeo con
   salida estructurada (tool use) y el usuario lo confirma.
5. **Explicación en lenguaje natural** del plan, generada por Claude a partir del
   JSON del plan. Claude no cambia ningún número.

### P2 · Solo si sobra tiempo

- Bonos con `simulate_fixed_income_by_amount` y CEDEARs o acciones según los
  sectores preferidos.
- Chat "preguntale a tu tesorero" usando el conector MCP de la API de Claude con
  **solo las herramientas de lectura habilitadas** (allowlist).
- OAuth dentro de la app.
- Resumen semanal por WhatsApp.

---

## Formatos de entrada

Crear ejemplos en `data/samples/` con una PyME ficticia ("Distribuidora del Sur
SRL": gasto mensual de unos $23 M y $120 M de caja).

**Calendario de pagos** (`calendario.xlsx` o `.csv`):

| fecha | concepto | monto | tipo | recurrencia |
|---|---|---|---|---|
| 2026-12-18 | Aguinaldo | 9500000 | egreso | unica |
| 2027-01-02 | Sueldos | 11000000 | egreso | mensual |
| 2027-01-10 | Proveedores | 7000000 | egreso | mensual |
| 2027-01-15 | Cobranza cliente A | 8000000 | ingreso | mensual |

- `tipo`: `ingreso` o `egreso`. `recurrencia`: `unica`, `mensual` o `quincenal`.
- Expandir las recurrencias dentro de un horizonte de 90 días.

**Flujo de caja** (`flujo.xlsx`): una fila por mes, con las columnas `mes`,
`ingresos` y una columna por categoría de gasto (`sueldos`, `proveedores`,
`impuestos`, `alquiler`, `otros`).

---

## Motor (`lib/engine/`), todo determinístico y con tests

- `cashflow.ts`: saldo diario proyectado a partir del saldo T0 y del calendario.
- `businessDays.ts`: días hábiles con fines de semana y feriados. Intentar
  `https://api.argentinadatos.com/v1/feriados/{año}`; si falla, usar una lista
  local en `data/feriados.json`.
- `plan.ts`:
  1. **Colchón** = días de colchón × gasto diario promedio. Va a efectivo o a un
     FCI money market.
  2. **Escalera:** por cada egreso (o grupo de egresos cercanos) que el colchón
     no cubre, una caución que **vence al menos 1 día hábil antes** del pago, por
     el monto faltante. Plazo entre 1 día y el máximo de la política. Tasa:
     `get_caucion_rate(plazo)`.
  3. **Excedente:** lo que sobra después de cubrir los pagos a 90 días más el
     colchón. En el MVP va a caución al plazo máximo o a un FCI.
  4. Respetar los instrumentos permitidos, los topes y `MAX_OPERATION_ARS`.
- `guardian.ts`: dado el plan, el saldo y un imprevisto, devolver si alcanza y
  qué acciones lo cubren, ordenadas por costo. Reglas: primero efectivo T0,
  después rescatar FCI, y nunca romper una caución.
- `projection.ts`: rendimiento a 3, 6 y 12 meses. Para caución, la tasa de IOL;
  para FCI, una TNA estimada y configurable. Tres escenarios (pesimista, base y
  optimista) moviendo la tasa ± un margen configurable. **Siempre como rango y
  con la leyenda "estimación, no garantía".**
- La fecha de liquidación real de cada operación sale de la respuesta de los
  `validate_*`, no de supuestos.

Tests mínimos (`vitest`): la caución vence antes del pago; nunca se invierte
plata que hace falta antes del vencimiento; el colchón se respeta; ninguna
operación supera `MAX_OPERATION_ARS`.

---

## UI básica (estilo violeta tipo IOL)

Paleta: violeta `#6A2BB8`, violeta profundo `#3B1A6B`, lavanda `#EDE5F9`, fondo
`#F4F2F7`, texto `#1C1426`. Fuente Inter. Tarjetas con bordes redondeados.

Páginas:

1. `/` **Inicio:** estado de la conexión con IOL, saldo T0 y modo de la cuenta.
2. `/datos` **Carga:** subir el calendario y el flujo, con una vista previa de la
   tabla y los errores.
3. `/politica` **Política:** el formulario de la política.
4. `/plan` **Plan:** "días de gastos cubiertos" en grande, barra de las tres
   capas, escalera de cauciones, proyección y la explicación de Claude.
5. `/operar` **Operaciones:** lista de operaciones propuestas, cada una con
   Preparar → (resultado de validate) → Enviar a IOL → link de confirmación →
   Verificar estado.
6. `/guardian` **Guardián:** formulario del imprevisto y resultado con las
   acciones propuestas.

---

## Reglas de seguridad (no negociables)

- Ninguna herramienta operativa se llama sin un **clic explícito** del usuario
  en la UI, y siempre después de un `validate_*` exitoso.
- Tope duro `MAX_OPERATION_ARS` en el servidor; rechazar cualquier monto mayor.
- Nunca llamar a `accept_ddjj` automáticamente. Si una operación requiere una
  declaración jurada, mostrar el texto (`get_ddjj`) y frenar.
- El token y la API key quedan solo en el servidor. No loguear el token.
- Registrar cada propuesta, validación, envío y resultado en
  `data/audit-log.jsonl` (fecha, acción, parámetros, respuesta y motivo).
- Mostrar en la UI que no es asesoramiento financiero; la propia IOL lo aclara
  en la página del MCP.

---

## Cronograma sugerido (12:30 a 19:00)

| Hora | Qué |
|---|---|
| 12:30–13:15 | Token, `list-tools`, `get_balance` real. **13:15: decidir si se pasa al plan B.** |
| 13:15–15:00 | Adaptador, motor con tests y carga del calendario. Una persona arranca la UI con datos de ejemplo. |
| 15:00–16:00 | UI del plan y ejecución de una caución real. **Fin de P0.** |
| 16:00–17:45 | P1: guardián, FCI, proyecciones y explicación de Claude. |
| 17:45–18:30 | Congelar el código. Ensayar la demo y grabar el video de respaldo. |
| 18:30–19:00 | Margen para imprevistos. |

## Guion de la demo (3 minutos)

1. Subir el calendario de la distribuidora ficticia.
2. Elegir la política: 1,5 meses de colchón, caución y FCI.
3. Ver el plan: días cubiertos, tres capas y escalera hasta el aguinaldo, los
   sueldos y los proveedores.
4. Ejecutar una caución real chica y confirmar con el link de IOL.
5. Imprevisto: "mañana hay que pagar $5 M". El guardián propone rescatar el FCI y
   la plata llega a tiempo.

---

## Decisiones abiertas (completar en el equipo)

- [ ] ¿Qué cuenta de IOL se usa para la demo y con cuánto saldo?
- [ ] ¿Monto exacto de la caución real de la demo? (menor a `MAX_OPERATION_ARS`)
- [ ] ¿Qué FCI money market se usa? Elegirlo de `get_fci_funds`.
- [ ] ¿Quién se encarga de cada bloque? (MCP, motor, UI, demo)

## Convenciones para Claude Code

- TypeScript estricto. Nada de `any` en el adaptador de IOL ni en el motor.
- Los montos se manejan en pesos enteros (centavos aparte si hace falta); las
  fechas en ISO `YYYY-MM-DD` y la zona horaria `America/Argentina/Buenos_Aires`.
- Antes de usar una herramienta de IOL, revisar su `inputSchema` en
  `docs/iol-tools.md`.
- Cambios chicos y verificables. Correr `npm run test` antes de cada commit.

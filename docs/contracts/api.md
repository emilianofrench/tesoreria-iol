# Contrato HTTP (`app/api/*`)

Tipos en [`types.ts`](types.ts). Todas las respuestas son JSON. Los errores siempre llegan
como `ApiError` con un status HTTP coherente (400 VALIDATION, 401 IOL_UNAUTHORIZED,
409 OVER_LIMIT/BELOW_MINIMUM/REQUIRES_DDJJ, 422 MISSING_DATA, 502 IOL_UNAVAILABLE/IOL_REJECTED).

**Front, mientras el back no esté listo:** cada endpoint tiene un JSON de ejemplo en
`data/samples/api/<endpoint>.json` (tarea B-0). Usar `NEXT_PUBLIC_USE_SAMPLES=true` para leerlos.

Persistencia (back): `data/onboarding.json`, `data/calendar.json`, `data/flow.json`,
`data/plan.json`, `data/operations.json`, `data/audit-log.jsonl`.

---

## IOL y mercado

### `GET /api/iol/status` → `IolStatus`
Llama a `get_access_mode` y `get_balance`. No falla si IOL está caído: devuelve
`connected: false` y `error`. La usa `/` (inicio) y el header de todas las páginas.

`auth` dice de dónde sale el token: `"oauth"` (botón "Conectar con IOL"), `"env"` (`IOL_MCP_TOKEN`) o `"none"`.

### Conectar con IOL (OAuth)
- `GET /api/iol/connect?returnTo=/` → redirige al login de IOL. Registro dinámico de la app (`/register`) + PKCE S256.
- `GET /api/iol/callback` → cambia el `code` por el token, lo guarda en la cookie httpOnly cifrada `iol_session`
  (AES-256-GCM con `SESSION_SECRET`) y vuelve a `returnTo?iol=conectado` (o `?iol_error=...`). El token se renueva
  solo con el `refresh_token`. Si no hay cookie, el cliente MCP usa `IOL_MCP_TOKEN`.
- `POST /api/iol/disconnect` → borra la sesión de este navegador.

### `GET /api/market` → `MarketSnapshot`
`get_caucion_rate` para los plazos 1, 7, 14, 30 y `policy.maxCaucionDays`, más
`get_fci_funds` (`plazo_fijo_pesos` y `renta_fija_pesos`). Cache en memoria de 5 minutos.

---

## 1. Onboarding

### `GET /api/onboarding` → `Onboarding | null`
### `PUT /api/onboarding`
Body: `{ company: CompanyProfile, policy: TreasuryPolicy }` → `Onboarding`.
Validaciones: `cushionDays` de 0 a 180, `maxCaucionDays` de 1 a 120, `maxPerOperation > 0`.
Si `maxPerOperation > MAX_OPERATION_ARS`, se guarda igual y la respuesta trae
`warnings: ["Se aplicará el tope del servidor: $X"]`.

Valores por defecto para precargar el formulario: `GET /api/onboarding/defaults` → `TreasuryPolicy`.

---

## 2. Carga de datos

### `POST /api/upload/calendar` (multipart, campo `file`: `.xlsx` o `.csv`)
→ `CalendarUploadResult`. Si `errors.length > 0`, `saved = false` y no se pisa lo anterior.

### `GET /api/upload/calendar` → `{ rows: CalendarRow[] } | null`

### `POST /api/upload/flow` (multipart, campo `file`)
→ `FlowUploadResult`.
- Si las columnas coinciden: `status: "ok"`, `saved: true`.
- Si no: `status: "needs_mapping"` con la `proposal` de Claude y un `uploadId`. No se guarda nada.

### `POST /api/upload/flow/mapping`
Body: `{ uploadId: string, mapping: Record<string, CanonicalColumn> }` (el mapeo
que confirmó o corrigió el usuario) → `FlowUploadResult` con `status: "ok"`.

### `GET /api/samples/:name`
Descarga los ejemplos (`calendario.xlsx`, `calendario.csv`, `flujo.xlsx`) para el botón
"Usar datos de ejemplo" de la demo.

---

## 3. Detección

### `GET /api/analysis` → `Analysis`
422 `MISSING_DATA` si falta el onboarding o el calendario (el flujo es opcional). El
saldo inicial sale de IOL (`get_balance`, `arg_ars.available.t0`) más
`company.declaredCash`. En la demo, la caja de la PyME ficticia ($120 M) se declara en
el onboarding, porque la cuenta real tiene unos pocos pesos.

---

## 4-5. Plan y sugerencias

### `POST /api/plan` → `Plan`
Recalcula con los datos actuales, el mercado y la política. Guarda `data/plan.json` y
reemplaza las operaciones `proposed` (no toca las que ya avanzaron). `plan.operations` trae como
máximo 3: el colchón en FCI, la primera caución de la escalera y el excedente, cada una por
`min(monto, tope)`.

### `GET /api/plan` → `Plan | null` (el último calculado)

### `POST /api/plan/explain`
Body: `{ planId }` → `ExplainResponse`. Claude recibe el JSON del plan y redacta la
explicación. Si falla la API, devuelve un texto armado por plantillas (nunca un 500).

---

## 6. Operaciones

Regla: **cada llamada a una herramienta operativa sale de un clic.** El server
vuelve a chequear el tope (`min(policy.maxPerOperation, MAX_OPERATION_ARS)`) y el mínimo
de IOL antes de llamar a cualquier `validate_*`.

### `GET /api/operations` → `ProposedOperation[]`

### `POST /api/operations/:id/prepare` → `ProposedOperation`
Llama a `validate_caucion`, `validate_fci_subscription` o `validate_fci_redemption`.
- En modo **Confirmar**: la respuesta trae `confirmation_url` → `status: "awaiting_confirmation"`
  y `confirmation` completo. **No hay más llamadas operativas.**
- En modo **automático**: trae `validation_id` → `status: "validated"`.
- Si IOL pide DDJJ: 409 `REQUIRES_DDJJ` con `details: { ddjjUrl }`. Se frena; nunca se llama a `accept_ddjj`.

### `POST /api/operations/:id/send` → `ProposedOperation`
Solo si `status === "validated"` (modo automático): llama a `place_caucion`,
`subscribe_fci` o `redeem_fci` con el `validation_id` y los **mismos argumentos**.
Si `status === "awaiting_confirmation"`, devuelve la operación sin cambios (el front
abre `confirmation.url`). **Recomendación: demo en modo Confirmar.**

### `POST /api/operations/:id/check` → `ProposedOperation`
Busca la operación en `get_activities` (del día) por monto o instrumento y, si encuentra
`transaction_id`, llama a `get_order_status`. Pasa a `executed` o queda igual.

---

## 7. Guardián

### `POST /api/guardian`
Body: `GuardianRequest` → `GuardianResult`. Si hace falta un rescate, crea una
`ProposedOperation` con `source: "guardian"` (por `min(rescate, tope)`) y la referencia en `actions[].operationId`;
el front la ejecuta con los endpoints de operaciones.
El rescate va en cuotapartes (`quantity`), calculadas con el valor de la cuotaparte de `get_portfolio`.
Sin tenencia real del FCI: con el mock se usa el valor de cuotaparte simulado; con IOL real `quantity`
queda vacía y `prepare` responde 400 `VALIDATION` (no hay nada que rescatar).

---

## P2 · Bonos

### `GET /api/bonds` → `BondsResponse`
Usa la curva "Pesos · tasa fija · soberana" (`get_yield_curve`). Para cada caución del plan,
busca la LECAP o BONCAP de mayor TIR que pague antes del pago que esa plata tiene que cubrir:
para el excedente, antes del fin del horizonte. Una caución que cubre varios pagos lejanos
se abre en una escalera de letras. Cada candidata se simula con `simulate_fixed_income_by_amount`
y se compara con la caución al mismo plazo (`extraGain`), y la lista viene ordenada por `extraGain`.
**Solo simula: la app no compra bonos** (`place_order` no está habilitado). 422 si no hay plan.

## P2 · Chat "preguntale a tu tesorero"

### `POST /api/chat`
Body: `ChatRequest` (el historial completo; el último mensaje es del usuario) → `ChatResponse`.
Claude responde usando solo estas herramientas de lectura: `ver_saldo_iol`, `ver_analisis`,
`ver_plan`, `ver_tasa_caucion`, `simular_imprevisto` (calcula, no crea operaciones),
`ver_alternativas_bonos` y `ver_operaciones`. **No puede operar.** `toolCalls` lista las que
usó, para mostrarlas como chips en la UI. Sin `ANTHROPIC_API_KEY` devuelve 422 `MISSING_DATA`.

## Audit

### `GET /api/audit?limit=50` → `AuditEntry[]` (las más recientes primero)


### `GET /api/plan/compare` → `PlanComparison`
Dos planes sobre la misma caja, sin guardar nada: **Prudente** (colchón en FCI money market + escalera de cauciones +
excedente en caución) y **Más rendimiento** (mismo colchón; pagos lejanos en LECAP si conviene contra la caución y
excedente en el FCI de renta fija con mayor TNA que no cayó más de 1 %). Siempre contra **plazo fijo** (mediana de la TNA a
30 días de los bancos, BCRA vía argentinadatos.com, con foto local de respaldo) y **dejarla quieta**.
- TNA de los FCI: cuotaparte de los últimos 90 días con `get_price_history` (IOL). Ya no se usa `fciEstimatedTna` si hay datos.
- Si la política incluye `"acciones"`, `stockIdeas` trae ideas por `policy.sectors` (variación de 90 días según IOL). No se operan.
- Para elegir: `PUT /api/onboarding` con `policy.profile` (`"conservador"` | `"rendimiento"`) y después `POST /api/plan`.
  En "rendimiento" el excedente se suscribe al FCI de renta fija (las LECAP se compran desde IOL).

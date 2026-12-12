# Herramientas del MCP de IOL

Fuente: los `inputSchema` reales del MCP (`https://mcp.invertironline.com`), leídos el
12/12/2026. Las respuestas marcadas **observada** se obtuvieron con una llamada real de
solo lectura (los montos de la cuenta están redondeados). Las marcadas **pendiente** hay
que completarlas con `scripts/list-tools.ts` o con el Inspector (tarea B-1).

## Lectura

### `get_access_mode` · sin argumentos
Observada: `{"mode":"automatic","saved_mode":"automatic"}`
Pendiente: el valor exacto para "Confirmar operaciones" (probablemente `"confirm"`) y para
"Solo lectura". El adaptador lo normaliza a `IolStatus.accessMode`.

### `get_balance` · sin argumentos
Observada (solo efectivo, por plazo):
```json
{
  "arg_ars":  { "totals": {"t0":3500,"t1":0,"t2":0,"t3":0},
                "available": {"t0":3500,"t1":0,"t2":0,"t3":0},
                "committed": {"t0":0,"t1":0,"t2":0,"t3":0},
                "available_for_withdrawal": 3500 },
  "arg_usd":  { "...": "misma forma" },
  "eeuu_usd": { "...": "misma forma" }
}
```
Lo que se usa: `arg_ars.available.t0` es el saldo inicial en ARS.

### `get_portfolio` · `{ country?: "argentina"|"estados_Unidos", currency?: "ARS"|"USD_MEP"|"USD_CCL" }`
Observada: `{ country, currency, exchange_rate, available_balance, total_valuation, balances: {…como get_balance}, positions: [] }`.
Pendiente: la forma de cada `positions[]` (para saber cuántas cuotapartes de FCI hay; lo usa el guardián).

### `get_activities` · `{ start_date?: "YYYY-MM-DD", end_date?: "YYYY-MM-DD" }`
Por defecto, los últimos 30 días. Pendiente: la forma de la respuesta y dónde viene el `transaction_id`.

### `get_order_status` · `{ order_id: integer }` (requerido)
`order_id` es el `transaction_id` de `get_activities`. **Solo sirve para órdenes de compra o venta**; puede no servir
para cauciones ni FCI. En ese caso se verifica con `get_activities`.

### `get_caucion_rates` · `{ caucion_type?: "colocadora"|"tomadora", currency?: "ARS"|"USD"|"USD_CCL" }`
Observada (sábado, mercado cerrado):
```json
{"result":[
  {"days":1,"due_date":"2026-12-15T00:00:00","rate":null,"min_amount":100000},
  {"days":2,"due_date":"2026-12-16T00:00:00","rate":null,"min_amount":100000},
  {"days":3,"due_date":"2026-12-17T00:00:00","rate":null,"min_amount":100000}
]}
```
Ojo: `days` parece contar días hábiles (1 = el lunes 15). Pendiente: confirmar si `rate` es una TNA en % (ej. 32.5) o un decimal.

### `get_caucion_rate` · `{ days: integer (requerido), caucion_type?, currency? }`
Observada: `{"days":7,"due_date":"2026-12-21T00:00:00","rate":null,"min_amount":100000}`
`days` = 7 da vencimiento el 21/12 (lunes): son 7 días corridos desde el lunes 14 a la
apertura. El adaptador toma `due_date` como fuente de verdad del vencimiento.

### `get_fci_funds` · `{ fci_type?: "plazo_fijo_pesos"|"renta_fija_pesos"|"renta_fija_dolares"|"renta_mixta_pesos"|"renta_variable_pesos" }`
Observada con `plazo_fijo_pesos` (money market):
```json
{"result":[
  {"description":"Premier Renta Corto Plazo En Pesos","fciType":"plazo_fijo_pesos","asset":"PRCPPEB","market":"BCBA","currency":"ARS","operable":true},
  {"description":"Adcap Ahorro Pesos Fondo De Dinero","fciType":"plazo_fijo_pesos","asset":"ADRDOLA","market":"BCBA","currency":"ARS","operable":true},
  {"description":"FCI MABRA BAVSA PESOS PLUS","fciType":"plazo_fijo_pesos","asset":"BAVPESA","market":"BCBA","currency":"ARS","operable":true}
]}
```
No trae rendimiento: por eso la TNA del FCI es configurable (`policy.fciEstimatedTna`).

### Bonos (P2)
- `get_fixed_income_analytics` · `{ ticker }`: precios, TIR/TEM como decimales, duration y flujo de fondos.
- `simulate_fixed_income_by_amount` · `{ ticker, amount > 0, currency?: "ARS"|"USD_MEP"|"USD_CCL" }`: no opera.

## Validación (no ejecuta nada)

Todas aceptan `rationale` (string, ≤ 140 caracteres): el motivo del **usuario**, para la
analítica de IOL. Si el usuario no dio un motivo, se manda `"unspecified"`. No hay que inventarlo.

### `validate_caucion` · `{ amount: number, days: integer, caucion_type?="colocadora", currency?="ARS", guarantees?=null, rationale? }`
Devuelve exactamente una de dos cosas:
- **Flujo estándar** (modo automático): `validation_id`, que se pasa tal cual a `place_caucion`.
- **Flujo de confirmación** (modo Confirmar): `confirmation_url`, `expires_at` y `expires_in`. **No hay que llamar a `place_caucion`.**

Pendiente: los campos de costos y liquidación. Hay que probarlo en día hábil y con ≥ $100.000.

### `validate_fci_subscription` · `{ asset: string, amount: number, ddjj_accept_token?, rationale? }`
Mismos dos flujos. En el flujo de confirmación, el reglamento del fondo se acepta en la
página de IOL. En el estándar puede devolver `requires_ddjj=True`: en ese caso la app **se frena**.

### `validate_fci_redemption` · `{ asset: string, quantity?: number, is_total?=false, ddjj_accept_token?, rationale? }`
`quantity` está en **cuotapartes**, no en pesos. Para rescatar $X hay que convertir con el
valor de la cuotaparte (de `get_portfolio`), o usar `is_total`.

## Ejecución (solo en modo automático, con `validation_id`)

| Herramienta | Argumentos |
|---|---|
| `place_caucion` | `{ validation_id, amount, days, caucion_type?, currency?, guarantees?, rationale? }`, que tienen que ser **iguales** a los validados |
| `subscribe_fci` | `{ validation_id, asset, amount, rationale? }` |
| `redeem_fci` | `{ validation_id, asset, quantity?, is_total?, rationale? }` |

## Prohibidas en la app

`accept_ddjj` (nunca automática), `update_access_mode` (la cambia un humano), `place_order`,
`cancel_order`, `create_stop_loss_or_take_profit` y `delete_stop_loss_or_take_profit`. El
adaptador no las expone.

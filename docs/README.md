# docs/ · Tesorero IOL

Todo lo que front y back tienen que acordar está acá. Si algo cambia, se cambia
**primero el contrato** y después el código. Hay que avisarle al otro en el chat del equipo.

| Archivo | Qué tiene | Dueño |
|---|---|---|
| [`estado.md`](estado.md) | **Empezar acá:** qué está hecho, cómo se corre, qué falta y el guion de la demo | los dos |
| [`tasks.md`](tasks.md) | Tareas divididas en Front (F) y Back/MCP (B), con horario y dependencias | los dos |
| [`flujo.md`](flujo.md) | El flujo del producto, pantalla por pantalla, y qué endpoint usa cada una | los dos |
| [`contracts/api.md`](contracts/api.md) | Endpoints HTTP (`app/api/*`): request, response y errores | Back |
| [`contracts/types.ts`](contracts/types.ts) | Tipos TypeScript compartidos. **Es la fuente de verdad.** Se copia a `lib/contracts.ts` | los dos |
| [`contracts/engine.md`](contracts/engine.md) | Reglas del motor (detección, plan, sugerencias, guardián) y casos de test | Back |
| [`iol-tools.md`](iol-tools.md) | Herramientas del MCP de IOL: `inputSchema` reales y respuestas observadas | Back |
| `fixtures-iol/` | Respuestas reales de IOL para el mock (`IOL_MOCK=true`) | Back |

## Decisión (12/12): demo 100 % simulada

La demo corre con `IOL_MOCK=true` (`npm run dev:mock`). La plata de la PyME es ficticia: los
$120 M se cargan como `declaredCash` en el onboarding, y **ninguna operación toca la cuenta real**.
- En modo simulado, `MAX_OPERATION_ARS` vale 150.000 por defecto, así que pasan las cauciones (el mínimo de IOL es $100.000).
- "Preparar" devuelve un link a `/api/mock/confirmar/...`, una página propia que imita la confirmación de IOL.
- "Verificar estado" da la operación por ejecutada.
- Las tasas simuladas de caución van de 23 % a 25 % TNA, en línea con las LECAP reales del 11/12.
- Los hallazgos de abajo aplican solo si algún día se opera en la cuenta real.

## Hallazgos del 12/12 a las 12:40 (leer antes de arrancar)

Se consultó el MCP real con herramientas de solo lectura. Los detalles están en `iol-tools.md`.

1. **La cuenta está en modo `automatic`, no en "Confirmar operaciones".** Antes de
   operar hay que pasarla a Confirmar (le piden a la IA el cambio y abren el link de
   configuración). Ese paso lo hace un humano.
2. **La caución tiene un mínimo de $100.000 por plazo** (`min_amount: 100000`). Choca con
   `MAX_OPERATION_ARS=50000` y el saldo actual es de unos $3.500. Para hacer una caución
   real en la demo hay que depositar al menos $100.000 y subir `MAX_OPERATION_ARS` a, por
   ejemplo, 150.000. Si no, la operación real de la demo pasa a ser **una suscripción a un
   FCI money market** (hay que verificar su mínimo con `validate_fci_subscription`).
3. **Hoy es sábado y las tasas vienen en `rate: null`** porque el mercado está cerrado. El
   motor tiene que funcionar con tasas nulas: usa una TNA de referencia configurable
   (`FALLBACK_CAUCION_TNA`) y lo marca en la UI como "tasa de referencia". Es probable que
   `validate_caucion` también falle hoy, así que hay que tener un video de respaldo o una
   operación de FCI.
4. **En modo Confirmar, `validate_*` ya devuelve el `confirmation_url`.** No hace falta
   llamar a `place_caucion` ni a `subscribe_fci`: el clic en "Preparar" valida y devuelve
   el link, y "Enviar a IOL" abre el link. En modo automático, `validate_*` devuelve un
   `validation_id` y recién `place_*` ejecuta. El contrato contempla los dos casos.
5. FCI money market disponibles (`plazo_fijo_pesos`): `PRCPPEB` (Premier Renta Corto
   Plazo), `ADRDOLA` (Adcap Ahorro Pesos) y `BAVPESA` (MABRA BAVSA Pesos Plus).

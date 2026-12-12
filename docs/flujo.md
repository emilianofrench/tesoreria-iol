# Flujo del producto

```
Onboarding ─► Carga (calendario + flujo) ─► Detección ─► Plan + sugerencias ─► Operar ─► Guardián
 /onboarding        /datos                   /analisis       /plan                 /operar    /guardian
```

El header de todas las páginas muestra el estado de IOL (`GET /api/iol/status`): si está
conectado o no, el modo, el saldo T0 y si se usa el mock. Hay un stepper con los pasos
1 a 4; un paso se habilita cuando el anterior tiene datos.

## 1. Onboarding · `/onboarding` (antes `/` + `/politica`)
Wizard de 3 pasos:
1. **Empresa:** nombre, rubro y caja fuera de IOL (`declaredCash`).
2. **Conexión IOL:** el estado y el modo de la cuenta. Si el modo no es "confirm", se
   muestra un aviso: "Recomendamos pasar la cuenta a *Confirmar operaciones*".
3. **Política:** colchón en días (slider, por defecto 45), instrumentos permitidos
   (checkboxes), plazo máximo de caución, tope por operación, FCI money market (select con
   `GET /api/market`.fci) y la TNA estimada del FCI.

`PUT /api/onboarding` → ir a `/datos`. `/` redirige a `/onboarding` si no hay onboarding y a `/plan` si lo hay.

## 2. Carga · `/datos`
Dos dropzones: **Calendario de pagos** (obligatorio) y **Flujo de caja** (opcional, mejora el gasto promedio).
- Botón "Usar datos de ejemplo" (Distribuidora del Sur SRL).
- Vista previa en tabla, con las filas con error resaltadas y el mensaje al lado.
- Si el flujo devuelve `needs_mapping`, aparece un modal con una tabla "columna del archivo →
  columna" (selects precargados con la propuesta de Claude y la confianza en colores) y un
  botón "Confirmar mapeo".

`POST /api/upload/calendar`, `POST /api/upload/flow` y `POST /api/upload/flow/mapping` → "Analizar" → `/analisis`.

## 3. Detección · `/analisis`
`GET /api/analysis`. Muestra:
- KPIs: ingresos y egresos a 90 días, neto, gasto diario promedio y el peor día (saldo mínimo).
- Gráfico de línea del saldo diario proyectado **sin invertir**, con los egresos grandes marcados.
- Lista de ingresos y egresos detectados (expandidos), con chips "mensual", "quincenal" y "única".
- Barras de gasto mensual por categoría.
- Si hay `shortfalls`, una alerta roja: "Te falta plata el día X".

Botón "Armar plan" → `POST /api/plan` → `/plan`.

## 4. Plan y sugerencias · `/plan`
`GET /api/plan` (o el resultado del POST).
- **Días de gastos cubiertos** en grande.
- Barra apilada de las 3 capas (liquidez, reserva y excedente).
- **Escalera de cauciones**: un Gantt con barras de `startDate` a `endDate` y los pagos como líneas verticales.
- **Sugerencias**: tarjetas con instrumento, monto, plazo, TNA (con el badge "tasa de
  referencia" si `tnaSource !== "iol"`), interés estimado y `reasonText`.
- Proyección a 3, 6 y 12 meses en rango, con la leyenda "estimación, no garantía".
- Explicación de Claude (`POST /api/plan/explain`), con skeleton mientras carga.
- `warnings` arriba de todo.
- CTA "Ir a operar (N operaciones de hoy)".

## 5. Operar · `/operar`
`GET /api/operations`. Cada operación es una tarjeta con su estado:

| Estado | Botón | Llama a |
|---|---|---|
| proposed | **Preparar** | `POST /:id/prepare` |
| awaiting_confirmation | **Confirmar en IOL** (abre `confirmation.url` en otra pestaña) y muestra cuánto falta para que venza | — |
| validated (modo automático) | **Enviar a IOL** (con un modal de "¿Seguro?") | `POST /:id/send` |
| awaiting_confirmation / sent | **Verificar estado** | `POST /:id/check` |
| executed / rejected / expired | — (badge) | — |

Muestra `validation.fees`, `settlementDate`, `netAmount` y un colapsable con `raw`.
Errores: `REQUIRES_DDJJ` → muestra el link y el texto "Esta operación requiere una
declaración jurada; aceptala en IOL". `OVER_LIMIT` y `BELOW_MINIMUM` → mensaje claro.

## 6. Guardián · `/guardian`
Formulario: monto, fecha (por defecto, mañana) y concepto → `POST /api/guardian`.
Resultado: semáforo (cubierto o no), lista ordenada de acciones (fuente, monto, cuándo
llega y costo), cauciones que no se tocan y un botón "Preparar rescate" que lleva al
flujo de `/operar` con la operación creada.

## Footer fijo
"Esto no es asesoramiento financiero. Las proyecciones son estimaciones, no garantías." y un link al audit log (`/audit`, P1).

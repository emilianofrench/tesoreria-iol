# Motor (`lib/engine/`): reglas y tests

TypeScript puro, sin I/O. Recibe datos y devuelve datos. Las tasas y los mínimos entran
como parámetro (`MarketSnapshot`), así que se testea sin IOL.

## Firmas

```ts
// businessDays.ts
isBusinessDay(d: IsoDate, holidays: Set<IsoDate>): boolean
prevBusinessDay(d, holidays): IsoDate      // estricto: el día hábil anterior a d
nextBusinessDay(d, holidays): IsoDate
addBusinessDays(d, n, holidays): IsoDate

// calendar.ts
parseCalendar(rows: unknown[][]): { rows: CalendarRow[]; errors: RowError[] }
expandRecurrences(rows: CalendarRow[], from: IsoDate, horizonDays: number, holidays): CashEvent[]

// flow.ts
parseFlow(rows: unknown[][], mapping?: Record<string, CanonicalColumn>): { rows: MonthlyFlowRow[]; errors: RowError[]; unknownColumns: string[] }
categorySummary(flow: MonthlyFlowRow[], events: CashEvent[]): CategorySummary[]
dailyAverageSpend(flow: MonthlyFlowRow[] | null, events: CashEvent[]): Ars

// cashflow.ts
analyze(input: { asOf; startingBalance; events; flow; holidays; horizonDays }): Analysis

// plan.ts
buildPlan(input: { analysis: Analysis; policy: TreasuryPolicy; market: MarketSnapshot; maxOperationArs: Ars; holidays }): Plan

// projection.ts
project(suggestions: Suggestion[], policy: TreasuryPolicy, market: MarketSnapshot): ProjectionPoint[]

// guardian.ts
guard(input: { plan: Plan; analysis: Analysis; request: GuardianRequest; fciPosition: Ars; holidays }): GuardianResult
```

## Detección de flujos (`analyze`)

- Los egresos que caen en un día no hábil se corren al **día hábil anterior** (hay que
  tener la plata antes) y los ingresos al **siguiente** (criterio conservador).
- `bigOutflows`: egresos mayores al 20 % del gasto mensual promedio.
- `shortfalls`: días con saldo proyectado < 0 **sin invertir nada**. Si hay alguno, el plan lo
  advierte en `warnings` y no invierte nada que haga falta antes de esa fecha.

## Plan (`buildPlan`), en este orden

1. **Colchón (liquidez)** = `cushionDays × dailyAverageSpend`. Va a `fci_mm` si está
   permitido y hay un `fciMoneyMarketAsset`; si no, a `efectivo`.
2. **Necesidad por egreso:** se recorren los egresos en orden. Para cada uno, la plata
   que hace falta ese día = egreso − ingresos previos − lo que ya está asignado. Lo que el
   colchón no cubre va a la escalera.
3. **Escalera (reserva):** agrupar los egresos que caen a ≤ 3 días hábiles entre sí.
   Por grupo, una caución con:
   - `endDate` ≤ `prevBusinessDay(primer egreso del grupo)`, o sea que vence **al menos 1 día hábil antes**;
   - `days` = días corridos desde `asOf` (o el siguiente hábil) hasta `endDate`, entre 1 y `maxCaucionDays`.
     Si el pago está más lejos que el máximo, se usa `maxCaucionDays` y se marca para renovar;
   - `amount` < `minAmount` de IOL → no hay caución; el monto queda en `fci_mm` o `efectivo` con razón `BELOW_IOL_MINIMUM`;
   - Las `Suggestion` son el plan de la empresa y **no se parten** por el tope.
4. **Excedente** = saldo − colchón − escalera − el mínimo saldo futuro necesario. Si es > 0,
   va a caución al plazo máximo permitido (o a `fci_mm` si la caución no está permitida).
   **Nunca** se invierte plata que hace falta antes del vencimiento.
5. **Tasa:** `quote.tna ?? market.fallbackTna`, con `tnaSource` igual a `iol` o a `fallback`.
   Si hubo fallback, se agrega el warning "Tasas de referencia: IOL no informó tasa (mercado cerrado)".
6. `coveredDays` = (colchón + escalera + excedente líquido) / `dailyAverageSpend`, redondeado hacia abajo.
7. `operations`: cada sugerencia de caución o FCI que empieza en el primer día hábil
   genera **una** `ProposedOperation` por `min(amount, policy.maxPerOperation, MAX_OPERATION_ARS)`.
   Si se recorta, la sugerencia pasa a `SPLIT_BY_LIMIT` y lo aclara en `reasonText`. Una
   caución cuyo tramo queda por debajo del mínimo de IOL no genera operación y suma un warning.

Interés estimado: `round(amount × tna × days / 365)`.

## Proyección

Base = TNA usada; pesimista = TNA − `scenarioMargin`; optimista = TNA + `scenarioMargin`.
Interés simple con reinversión mensual (capitalización compuesta mensual) a 3, 6 y 12 meses.
Siempre lleva `projectionDisclaimer: "estimación, no garantía"`.

## Guardián

Orden de fuentes: `efectivo_t0` → `fci_rescate` → `excedente_libre` (lo no colocado).
**Nunca romper una caución**: las cauciones van en `untouchedCauciones`. El rescate del
FCI money market se considera disponible en T+0 si se pide antes de las 15:00 y en T+1 si
no. Si `validate_fci_redemption` informa otra liquidación, manda lo que dice IOL.
`cost` = interés que se deja de ganar hasta la fecha del imprevisto.

## Tests mínimos (vitest), con un caso por regla

1. La caución vence al menos 1 día hábil antes del pago (incluye pago en lunes y feriado).
2. Nunca se invierte plata que hace falta antes del vencimiento (el saldo proyectado con el plan es ≥ colchón todos los días).
3. Se respeta el colchón.
4. Ninguna operación supera `min(maxPerOperation, MAX_OPERATION_ARS)`.
5. Una caución por debajo de `minAmount` no se propone.
6. Con `tna: null` se usa el fallback y aparece el warning.
7. Recurrencias: una mensual del 31 en febrero cae el último día del mes, y una quincenal genera 2 por mes.
8. El guardián nunca usa una caución, y el orden de las acciones es por costo.

/**
 * CONTRATO COMPARTIDO front ↔ back. Fuente de verdad.
 * Se copia tal cual a `lib/contracts.ts` (tarea B-0). Si se cambia, se cambia acá primero.
 *
 * Convenciones:
 *  - Montos: pesos ENTEROS (number, sin decimales). `Ars` es solo un alias para documentar.
 *  - Fechas: ISO `YYYY-MM-DD` (`IsoDate`), zona America/Argentina/Buenos_Aires.
 *  - Tasas: TNA como decimal (0.32 = 32 %). `null` = IOL no informó tasa (mercado cerrado).
 *  - Ningún número lo calcula el LLM. Los textos de Claude van en campos `explanation`.
 */

export type Ars = number;
export type IsoDate = string;
export type IsoDateTime = string;

// ───────────────────────────── Errores ─────────────────────────────

export type ApiErrorCode =
  | "VALIDATION"          // input inválido (archivo, formulario)
  | "IOL_UNAUTHORIZED"    // token vencido → repetir el flujo OAuth
  | "IOL_UNAVAILABLE"     // MCP caído o timeout
  | "IOL_REJECTED"        // IOL rechazó la validación/operación (ver message)
  | "OVER_LIMIT"          // monto > MAX_OPERATION_ARS o > tope de la política
  | "BELOW_MINIMUM"       // monto < mínimo de IOL (caución: min_amount)
  | "REQUIRES_DDJJ"       // la operación pide declaración jurada: se frena
  | "NOT_FOUND"
  | "MISSING_DATA";       // falta onboarding / calendario para calcular

export interface ApiError {
  error: { code: ApiErrorCode; message: string; details?: unknown };
}

// ──────────────────────────── 1. Onboarding ────────────────────────────

export type Instrument = "efectivo" | "caucion" | "fci_mm" | "fci_rf" | "bono" | "acciones"; // "bono" incluye LECAP y obligaciones negociables

/** Sectores para las ideas de acciones/CEDEARs (la app no las opera). */
export type Sector = "energia" | "bancos" | "utilities" | "materiales" | "tecnologia" | "consumo";

export interface CompanyProfile {
  name: string;               // "Distribuidora del Sur SRL"
  cuit?: string;
  sector?: string;            // rubro, texto libre
  declaredCash: Ars;          // caja fuera de IOL (banco). Saldo inicial = IOL T0 + esto
}

export interface TreasuryPolicy {
  cushionDays: number;              // colchón en días de gasto (ej. 45 = 1,5 meses)
  allowedInstruments: Instrument[]; // "efectivo" siempre se permite implícitamente
  maxCaucionDays: number;           // plazo máximo de caución (1..120)
  maxPerOperation: Ars;             // tope de la política; el server aplica min(esto, MAX_OPERATION_ARS)
  fciMoneyMarketAsset?: string;     // ej. "PRCPPEB"; elegido de GET /api/market
  fciEstimatedTna: number;          // TNA estimada para proyectar el FCI (ej. 0.28)
  scenarioMargin: number;           // ± para los escenarios (ej. 0.05 = ±5 pp)
  /** Plan elegido: "conservador" (default) o "rendimiento" (el excedente va a un FCI de renta fija). */
  profile?: PlanProfile;
  /** Si eligió acciones: sectores preferidos (vacío = sin preferencia). */
  sectors?: Sector[];
  /** Cuánto dura el plan, en meses (3, 6, 12 o 24 = "más de un año"). Las acciones entran desde 12. */
  horizonMonths?: 3 | 6 | 12 | 24;
}

export type PlanProfile = "conservador" | "rendimiento" | "acciones";

export interface Onboarding {
  company: CompanyProfile;
  policy: TreasuryPolicy;
  completedAt: IsoDateTime;
}

// ──────────────────────────── 2. Carga de datos ────────────────────────────

export type FlowType = "ingreso" | "egreso";
export type Recurrence = "unica" | "mensual" | "quincenal";

/** Una fila del calendario tal como la cargó el usuario. */
export interface CalendarRow {
  rowNumber: number;          // número de fila en el archivo (1 = primera fila de datos)
  fecha: IsoDate;
  concepto: string;
  monto: Ars;                 // siempre positivo; el signo lo da `tipo`
  tipo: FlowType;
  recurrencia: Recurrence;
}

/** Una fila cargada o editada a mano (PUT /api/upload/calendar): el servidor le pone el número. */
export type CalendarRowInput = Omit<CalendarRow, "rowNumber">;

/** Una ocurrencia concreta dentro del horizonte (recurrencias ya expandidas). */
export interface CashEvent {
  id: string;                 // `${rowNumber}-${fecha}`
  sourceRow: number;
  date: IsoDate;              // fecha original del calendario
  businessDate: IsoDate;      // corrida al día hábil anterior si cae en feriado o fin de semana (egresos) o al siguiente (ingresos)
  concept: string;
  amount: Ars;                // positivo
  type: FlowType;
}

export interface RowError {
  rowNumber: number;
  column?: string;
  message: string;            // en castellano, para mostrar tal cual
}

export interface CalendarUploadResult {
  rows: CalendarRow[];
  errors: RowError[];         // si hay errores, no se guarda nada
  saved: boolean;
}

/** Flujo de caja mensual (flujo.xlsx), una fila por mes. */
export interface MonthlyFlowRow {
  mes: string;                // "2026-07"
  ingresos: Ars;
  gastos: Record<string, Ars>; // { sueldos, proveedores, impuestos, alquiler, otros, ... }
}

export type CanonicalColumn =
  | "mes" | "ingresos" | "sueldos" | "proveedores" | "impuestos" | "alquiler" | "otros" | "ignorar";

/** Si las columnas no coinciden, Claude propone el mapeo y el usuario lo confirma. */
export interface ColumnMappingProposal {
  sourceColumns: string[];
  mapping: Record<string, CanonicalColumn>; // columna del archivo → columna canónica
  confidence: Record<string, number>;       // 0..1, para resaltar dudas en la UI
}

export interface FlowUploadResult {
  status: "ok" | "needs_mapping" | "error";
  rows?: MonthlyFlowRow[];
  proposal?: ColumnMappingProposal;         // cuando status = needs_mapping
  uploadId?: string;                        // para confirmar el mapeo
  errors: RowError[];
  saved: boolean;
}

// ──────────────────────────── 3. Detección de flujos ────────────────────────────

export interface DailyBalance {
  date: IsoDate;
  isBusinessDay: boolean;
  inflow: Ars;
  outflow: Ars;
  balance: Ars;               // saldo proyectado al cierre del día SIN invertir nada
}

export interface CategorySummary {
  category: string;           // "sueldos", "Proveedores", ...
  type: FlowType;
  monthlyAverage: Ars;
  share: number;              // 0..1 sobre el total del tipo
}

export interface Analysis {
  asOf: IsoDate;
  horizonDays: number;              // 90
  startingBalance: Ars;             // saldo T0 en ARS (IOL) + caja declarada
  dailyAverageSpend: Ars;           // gasto diario promedio (flujo.xlsx; si no hay, el calendario)
  events: CashEvent[];              // todos los eventos expandidos, ordenados
  daily: DailyBalance[];
  categories: CategorySummary[];
  totals: { inflows: Ars; outflows: Ars; net: Ars };
  minBalance: { date: IsoDate; amount: Ars }; // el peor día
  shortfalls: { date: IsoDate; amount: Ars }[]; // días con saldo < 0 (si los hay)
  bigOutflows: CashEvent[];         // egresos > 20 % del gasto mensual (aguinaldo, sueldos...)
}

// ──────────────────────────── 4. Mercado IOL ────────────────────────────

export interface CaucionQuote {
  days: number;
  dueDate: IsoDate;
  tna: number | null;         // null = IOL no informó tasa
  minAmount: Ars;             // IOL: 100000 al 12/12
}

export interface FciFund {
  asset: string;              // "PRCPPEB"
  description: string;
  fciType: "plazo_fijo_pesos" | "renta_fija_pesos" | "renta_fija_dolares" | "renta_mixta_pesos" | "renta_variable_pesos";
  currency: "ARS" | "USD";
  operable: boolean;
}

/** Rendimiento y riesgo de un FCI calculados con su cuotaparte diaria (get_price_history de IOL). */
export interface FundStats {
  asset: string;
  description: string;
  fciType: FciFund["fciType"];
  from: IsoDate;
  to: IsoDate;
  days: number;
  tna: number;                // rendimiento del período anualizado (simple)
  volatility: number;         // anualizada
  maxDrawdown: number;        // peor caída desde un máximo (0.003 = −0,3 %)
  downDays: number;           // ruedas en que bajó la cuotaparte
  source: "iol";
}

/** Tasas reales de referencia del modo simulado (ver lib/iol/reference-rates.ts). */
export interface ReferenceRates {
  asOf: IsoDate;              // fecha del último valor de cuotaparte usado
  fciMmTna: number;           // mediana de los FCI money market en pesos
  plazoFijoTna: number;       // mediana del plazo fijo (clientes) de los bancos
  funds: number;              // cuántos fondos entraron en la mediana
  source: string;
}

export interface MarketSnapshot {
  fetchedAt: IsoDateTime;
  caucion: CaucionQuote[];    // plazos consultados: 1, 7, 14, 30 y maxCaucionDays
  fallbackTna: number;        // FALLBACK_CAUCION_TNA, se usa cuando tna === null
  fci: FciFund[];
  /** Solo en modo simulado: las tasas reales con las que se armó la curva de caución. */
  reference?: ReferenceRates;
}

export interface IolStatus {
  connected: boolean;
  mock: boolean;                                      // IOL_MOCK=true
  accessMode: "automatic" | "confirm" | "read_only" | "unknown"; // se normaliza lo que devuelva get_access_mode
  balance?: { t0: Ars; t1: Ars; t2: Ars; t3: Ars; availableForWithdrawal: Ars };
  error?: { code: ApiErrorCode; message: string };
  /** De dónde sale el token: "oauth" = botón Conectar con IOL (cookie), "env" = IOL_MCP_TOKEN, "none" = sin token o mock. */
  auth?: "oauth" | "env" | "none";
}

// ──────────────────────────── 5. Plan y sugerencias ────────────────────────────

export type Layer = "liquidez" | "reserva" | "excedente";

export type ReasonCode =
  | "CUSHION"                 // colchón de N días
  | "COVERS_PAYMENT"          // caución que vence antes de un egreso
  | "SURPLUS"                 // excedente a 90 días
  | "BELOW_IOL_MINIMUM"       // no se cauciona: monto < mínimo IOL → queda en FCI/efectivo
  | "INSTRUMENT_NOT_ALLOWED"  // la política no permite el instrumento ideal
  | "SPLIT_BY_LIMIT";         // partida en varias operaciones por el tope

export interface Suggestion {
  id: string;
  layer: Layer;
  instrument: Instrument;
  amount: Ars;
  startDate: IsoDate;               // cuándo se coloca
  endDate?: IsoDate;                // vencimiento (caución) o fecha estimada de rescate
  days?: number;
  tna: number | null;
  tnaSource: "iol" | "fallback" | "estimada";
  estimatedInterest: Ars;           // con la tna usada; 0 si es efectivo
  covers: string[];                 // ids de CashEvent que cubre
  reason: ReasonCode;
  reasonText: string;               // texto determinístico armado por el motor (no LLM)
  operationId?: string;             // si es ejecutable hoy → ProposedOperation.id
}

export interface ProjectionPoint {
  months: 3 | 6 | 12 | 24;
  pessimistic: Ars;
  base: Ars;
  optimistic: Ars;
}

export interface Plan {
  id: string;
  createdAt: IsoDateTime;
  asOf: IsoDate;
  coveredDays: number;              // "días de gastos cubiertos" (número grande en /plan)
  layers: Record<Layer, Ars>;       // barra apilada
  suggestions: Suggestion[];        // ordenadas por startDate
  ladder: Suggestion[];             // subconjunto de cauciones (escalera, Gantt)
  payments: CashEvent[];            // egresos que se marcan en el Gantt
  projection: ProjectionPoint[];
  projectionDisclaimer: "estimación, no garantía";
  warnings: string[];               // ej. "Tasas de referencia: el mercado está cerrado"
  operations: ProposedOperation[];  // lo ejecutable hoy (va a /operar)
}

// ──────────────────────────── 5c. Escenarios (GET /api/plan/scenario) ────────────────────────────

/** Supuestos del escenario: % de cambio en ingresos y egresos, y días de colchón. */
export interface ScenarioChange {
  sales: number;
  spend: number;
  cushionDays: number;
}

export interface ScenarioSide {
  cushionDays: number;
  coveredDays: number;
  layers: Record<Layer, Ars>;
  minBalance: { date: IsoDate; amount: Ars };
  shortfall: { date: IsoDate; amount: Ars } | null; // primer día en rojo
  yield3m: Ars;                                     // estimación base, no garantía
  daily: { date: IsoDate; balance: Ars }[];
}

export interface ScenarioComparison {
  change: ScenarioChange;
  current: ScenarioSide;
  scenario: ScenarioSide;
}

// ──────────────────────────── 5b. Comparación de planes (GET /api/plan/compare) ────────────────────────────

export interface PlanOptionLine {
  label: string;                    // "Caución", "FCI Premier Renta Fija Ahorro"…
  instrument: Instrument;
  amount: Ars;
  tna: number | null;
  tnaSource: Suggestion["tnaSource"];
}

export interface PlanOption {
  profile: PlanProfile;
  label: string;                    // "Prudente" | "Más rendimiento" | "Con acciones"
  summary: string;                  // texto determinístico (no LLM)
  risk: "bajo" | "medio" | "alto";
  riskText: string;
  liquidity: string;
  layers: Record<Layer, Ars>;
  lines: PlanOptionLine[];
  tna: number;                      // TNA ponderada sobre toda la caja (el efectivo cuenta 0)
  projection: ProjectionPoint[];    // sobre `principal`
  worstDrawdown: number;            // peor caída histórica de lo invertido en FCI (ponderada)
  operationsToday: number;
  selected: boolean;
  extras: string[];                 // ej. LECAP para pagos lejanos (solo simulación)
}

export interface Benchmark {
  id: "plazo_fijo" | "quieta";
  label: string;
  tna: number;
  source: string;                   // de dónde sale la tasa
  detail: string;
  projection: ProjectionPoint[];    // sobre `principal`
}

export interface StockIdea {
  symbol: string;
  name: string;
  sector: Sector;
  return90d: number | null;         // variación del precio en 90 días (get_price_history de IOL)
  maxDrawdown: number | null;
}

/** Obligación negociable (deuda de empresa) de la curva de IOL. Va al nivel de bonos: plan "Más rendimiento". */
export interface OnIdea {
  symbol: string;
  maturityDate: IsoDate;
  tir: number;                      // decimal, de la curva de IOL
  curveLabel: string;               // cómo la llama IOL (ej. moneda y ley)
}

export interface PlanComparison {
  asOf: IsoDate;
  horizonMonths: 3 | 6 | 12 | 24;   // la ganancia grande se muestra a este plazo
  principal: Ars;                   // la caja que reparte el plan
  options: PlanOption[];            // sin acciones (Prudente y, si hay datos, Más rendimiento) y "Con acciones"
  benchmarks: Benchmark[];          // plazo fijo y "dejarla quieta"
  funds: FundStats[];               // los FCI analizados (datos de IOL)
  stockIdeas: StockIdea[];
  onIdeas: OnIdea[];                // si la política incluye "bono": ON de mayor TIR de la curva de IOL
  notes: string[];
  disclaimer: "estimación, no garantía";
}

// ──────────────────────────── 6. Operaciones ────────────────────────────

export type OperationKind = "caucion" | "fci_subscription" | "fci_redemption" | "stock_buy"; // stock_buy: acción/CEDEAR a mercado, por monto, solo con link de confirmación

export type OperationStatus =
  | "proposed"     // salió del plan / guardián
  | "validated"    // validate_* OK (automatic: hay validationId)
  | "awaiting_confirmation" // hay confirmationUrl: el usuario tiene que abrirlo
  | "sent"         // place_*/subscribe/redeem llamado (solo en modo automatic)
  | "executed"     // verificado en get_activities / get_order_status
  | "rejected"
  | "expired";     // venció el link

export interface ProposedOperation {
  id: string;
  kind: OperationKind;
  amount?: Ars;                     // caución y suscripción
  days?: number;                    // caución
  asset?: string;                   // FCI
  quantity?: number;                // rescate parcial (cuotapartes)
  isTotal?: boolean;                // rescate total
  source: "plan" | "guardian";
  suggestionId?: string;
  status: OperationStatus;
  validation?: ValidationResult;
  confirmation?: { url: string; expiresAt: IsoDateTime };
  iolTransactionId?: number;        // de get_activities, para get_order_status
  history: { at: IsoDateTime; status: OperationStatus; note?: string }[];
}

export interface ValidationResult {
  flow: "standard" | "confirmation";
  validationId?: string;            // flow = standard
  confirmationUrl?: string;         // flow = confirmation
  expiresAt?: IsoDateTime;
  /** Lo que IOL informe de costos/liquidación. El shape exacto se completa en iol-tools.md. */
  fees?: Ars;
  settlementDate?: IsoDate;
  netAmount?: Ars;
  raw: unknown;                     // respuesta completa de IOL, para mostrar/debug
}

// ──────────────────────────── 7. Guardián ────────────────────────────

export interface GuardianRequest {
  amount: Ars;
  date: IsoDate;
  concept?: string;
}

export interface GuardianAction {
  order: number;                    // 1 = más barata
  source: "efectivo_t0" | "fci_rescate" | "excedente_libre";
  amount: Ars;
  availableOn: IsoDate;             // cuándo llega la plata (liquidación)
  arrivesInTime: boolean;
  cost: Ars;                        // interés que se deja de ganar
  operationId?: string;             // rescate ejecutable
}

/** "¿Y si me pagan tarde?": un ingreso del calendario se atrasa `delayDays` días corridos. */
export interface LateCollectionRequest {
  eventId?: string;                 // id de CashEvent (ingreso); si falta, el próximo ingreso
  delayDays: number;                // 1-90
}

export interface LateCollectionResult extends GuardianResult {
  event: { id: string; concept: string; amount: Ars; date: IsoDate };
  newDate: IsoDate;                 // día hábil en que entraría la plata
  /** Primer día en que el efectivo no alcanza sin rescatar (si lo hay). */
  firstShortDate?: IsoDate;
}

export interface GuardianResult {
  covered: boolean;
  shortfall: Ars;                   // 0 si alcanza
  actions: GuardianAction[];
  newMinBalance: { date: IsoDate; amount: Ars };
  untouchedCauciones: string[];     // ids de Suggestion: nunca se rompe una caución
  message: string;                  // determinístico
}

// ──────────────────────────── 8. Explicación (Claude) ────────────────────────────

export interface ExplainResponse {
  planId: string;
  explanation: string;              // markdown corto; no puede introducir números nuevos
  model: string;
}

// ──────────────────────────── Audit log ────────────────────────────

export interface AuditEntry {
  at: IsoDateTime;
  action: "propose" | "validate" | "send" | "status" | "guardian" | "guardian_late_collection" | "upload" | "policy";
  operationId?: string;
  params: unknown;
  response: unknown;
  reason: string;
}

// ──────────────────────────── P2 · Bonos y letras ────────────────────────────

/** Un bono/letra de la curva de tasa fija en pesos (get_yield_curve). */
export interface BondPoint {
  ticker: string;                   // "S29E7"
  maturityDate: IsoDate;
  days: number;                     // días al vencimiento desde la liquidación
  tir: number;                      // decimal
  tna: number | null;
  dirtyPrice: number;               // por 100 nominales
  residual: number | null;          // TIR − curva: > 0 = "barato" contra la curva
  state: "fitted" | "shown" | "invalid";
}

/** simulate_fixed_income_by_amount normalizado. No ejecuta nada. */
export interface BondSimulation {
  ticker: string;
  instrumentType: string;           // "BILL", "BOND"...
  settlementDate: IsoDate;
  maturityDate: IsoDate;
  amountInvested: Ars;
  nominals: number;
  totalToCollect: Ars;
  gain: Ars;
  gainPct: number;                  // decimal
  tir: number;
  cashFlows: { date: IsoDate; amount: Ars }[];
}

/** Alternativa con bono/letra a una caución del plan (o al excedente). */
export interface BondAlternative {
  suggestionId: string;             // la Suggestion (caución) que podría reemplazar
  deadline: IsoDate;                // la letra tiene que vencer en o antes de esta fecha
  amount: Ars;
  bond: BondPoint;
  simulation: BondSimulation;
  caucionGainSameDays: Ars;         // lo que daría la caución del plan en el mismo plazo
  extraGain: Ars;                   // simulation.gain − caucionGainSameDays
  reasonText: string;
}

export interface BondsResponse {
  asOf: IsoDateTime;                // hora del último ajuste de la curva
  curveLabel: string;               // "Pesos · tasa fija · soberana"
  allowedByPolicy: boolean;         // policy.allowedInstruments incluye "bono"
  alternatives: BondAlternative[];
  disclaimer: "estimación, no garantía";
  note: string;                     // los bonos se muestran; la app no los opera
}

// ──────────────────────────── P2 · Chat "preguntale a tu tesorero" ────────────────────────────

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];          // historial completo, el último es del usuario
}

export interface ChatResponse {
  reply: string;                    // markdown
  toolCalls: { name: string; input: unknown }[]; // herramientas (de solo lectura) que usó
  model: string;
}

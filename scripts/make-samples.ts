/**
 * Genera los datos de ejemplo de "Distribuidora del Sur SRL":
 *  - data/samples/calendario.csv / calendario.xlsx
 *  - data/samples/flujo.xlsx / flujo-columnas-raras.xlsx
 *  - data/samples/api/*.json (respuestas de ejemplo de cada endpoint, tipadas con lib/contracts.ts)
 *
 *   npx tsx scripts/make-samples.ts
 *
 * Los números se calculan acá (no a mano) para que todo cierre. NO es el motor real:
 * es una aproximación determinística para que el front tenga datos coherentes.
 */
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import type {
  Analysis, AuditEntry, CalendarRow, CalendarUploadResult, CashEvent, CategorySummary,
  ColumnMappingProposal, DailyBalance, ExplainResponse, FlowUploadResult, GuardianResult,
  IolStatus, MarketSnapshot, MonthlyFlowRow, Onboarding, Plan, ProjectionPoint,
  ProposedOperation, Suggestion, TreasuryPolicy, ValidationResult,
} from "../lib/contracts";

const ROOT = path.resolve(__dirname, "..");
const SAMPLES = path.join(ROOT, "data/samples");
const API = path.join(SAMPLES, "api");
fs.mkdirSync(API, { recursive: true });

// ───────────────────────── Fechas ─────────────────────────
const AS_OF = "2026-12-12"; // sábado
const HORIZON = 90;
const HOLIDAYS = new Set(["2026-12-25", "2027-01-01", "2027-02-08", "2027-02-09"]);

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => { const x = toDate(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
const isBiz = (d: string) => { const w = toDate(d).getUTCDay(); return w !== 0 && w !== 6 && !HOLIDAYS.has(d); };
const prevBiz = (d: string) => { let x = addDays(d, -1); while (!isBiz(x)) x = addDays(x, -1); return x; };
const nextBiz = (d: string) => { let x = addDays(d, 1); while (!isBiz(x)) x = addDays(x, 1); return x; };
const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const ymd = (y: number, m: number, d: number) => iso(new Date(Date.UTC(y, m, Math.min(d, lastDay(y, m)))));
const END = addDays(AS_OF, HORIZON - 1); // 2027-03-11
const SETTLE = isBiz(AS_OF) ? AS_OF : nextBiz(AS_OF); // 2026-12-14: IOL cuenta el plazo desde el próximo hábil

// ───────────────────────── Calendario ─────────────────────────
type Raw = Omit<CalendarRow, "rowNumber">;
const RAW: Raw[] = [
  { fecha: "2026-12-15", concepto: "Cobranza cliente B", monto: 5000000, tipo: "ingreso", recurrencia: "quincenal" },
  { fecha: "2026-12-16", concepto: "Ventas mostrador", monto: 2500000, tipo: "ingreso", recurrencia: "quincenal" },
  { fecha: "2026-12-28", concepto: "Cobranza cadena de supermercados", monto: 6000000, tipo: "ingreso", recurrencia: "mensual" },
  { fecha: "2026-12-18", concepto: "Aguinaldo", monto: 9500000, tipo: "egreso", recurrencia: "unica" },
  { fecha: "2026-12-20", concepto: "Impuestos (IVA + IIBB)", monto: 2500000, tipo: "egreso", recurrencia: "mensual" },
  { fecha: "2026-12-22", concepto: "Proveedores (pedido fiestas)", monto: 4500000, tipo: "egreso", recurrencia: "unica" },
  { fecha: "2026-12-30", concepto: "Cobranza ventas de fiestas", monto: 8000000, tipo: "ingreso", recurrencia: "unica" },
  { fecha: "2026-12-26", concepto: "Servicios y fletes", monto: 1300000, tipo: "egreso", recurrencia: "mensual" },
  { fecha: "2027-01-02", concepto: "Sueldos", monto: 11000000, tipo: "egreso", recurrencia: "mensual" },
  { fecha: "2027-01-05", concepto: "Alquiler depósito", monto: 1200000, tipo: "egreso", recurrencia: "mensual" },
  { fecha: "2027-01-10", concepto: "Proveedores", monto: 7000000, tipo: "egreso", recurrencia: "mensual" },
  { fecha: "2027-01-15", concepto: "Cobranza cliente A", monto: 9000000, tipo: "ingreso", recurrencia: "mensual" },
];
const calendarRows: CalendarRow[] = RAW.map((r, i) => ({ rowNumber: i + 1, ...r }));
const HEADER = ["fecha", "concepto", "monto", "tipo", "recurrencia"];

fs.writeFileSync(
  path.join(SAMPLES, "calendario.csv"),
  [HEADER.join(","), ...RAW.map((r) => [r.fecha, r.concepto, r.monto, r.tipo, r.recurrencia].join(","))].join("\n") + "\n",
);
writeXlsx("calendario.xlsx", "Calendario", [HEADER, ...RAW.map((r) => [r.fecha, r.concepto, r.monto, r.tipo, r.recurrencia])]);

function occurrences(r: CalendarRow): string[] {
  const out: string[] = [];
  const start = toDate(r.fecha);
  const day = start.getUTCDate();
  if (r.recurrencia === "unica") return [r.fecha];
  for (let k = 0; k < 6; k++) {
    const y = start.getUTCFullYear(), m = start.getUTCMonth() + k;
    out.push(ymd(y, m, day));
    if (r.recurrencia === "quincenal") out.push(ymd(y, m, day <= 15 ? day + 15 : day - 15 + 31));
  }
  return out.filter((d) => d >= r.fecha).sort();
}

const events: CashEvent[] = calendarRows
  .flatMap((r) =>
    occurrences(r)
      .filter((d) => d >= AS_OF && d <= END)
      .map((d): CashEvent => ({
        id: `${r.rowNumber}-${d}`,
        sourceRow: r.rowNumber,
        date: d,
        businessDate: isBiz(d) ? d : r.tipo === "egreso" ? prevBiz(d) : nextBiz(d),
        concept: r.concepto,
        amount: r.monto,
        type: r.tipo,
      })),
  )
  .sort((a, b) => a.businessDate.localeCompare(b.businessDate) || a.id.localeCompare(b.id));

// ───────────────────────── Flujo de caja ─────────────────────────
const FLOW: MonthlyFlowRow[] = [
  ["2026-06", 23800000, 10800000, 6900000, 2450000, 1200000, 1450000],
  ["2026-07", 24500000, 10900000, 7200000, 2500000, 1200000, 1300000],
  ["2026-08", 22900000, 10900000, 6800000, 2550000, 1200000, 1250000],
  ["2026-09", 25200000, 11000000, 7100000, 2480000, 1200000, 1400000],
  ["2026-10", 24000000, 11000000, 7000000, 2520000, 1200000, 1350000],
  ["2026-11", 23600000, 11000000, 7050000, 2500000, 1200000, 1300000],
].map(([mes, ingresos, sueldos, proveedores, impuestos, alquiler, otros]) => ({
  mes: mes as string,
  ingresos: ingresos as number,
  gastos: { sueldos, proveedores, impuestos, alquiler, otros } as Record<string, number>,
}));
const CATS = ["sueldos", "proveedores", "impuestos", "alquiler", "otros"];
writeXlsx("flujo.xlsx", "Flujo", [
  ["mes", "ingresos", ...CATS],
  ...FLOW.map((f) => [f.mes, f.ingresos, ...CATS.map((c) => f.gastos[c])]),
]);
const WEIRD = ["Período", "Ventas cobradas", "Haberes", "Compras mercadería", "AFIP/ARCA", "Alquiler local", "Varios"];
writeXlsx("flujo-columnas-raras.xlsx", "Hoja1", [
  WEIRD,
  ...FLOW.map((f) => [f.mes, f.ingresos, ...CATS.map((c) => f.gastos[c])]),
]);

const monthlySpend = Math.round(FLOW.reduce((s, f) => s + CATS.reduce((a, c) => a + f.gastos[c], 0), 0) / FLOW.length);
const dailyAverageSpend = Math.round((monthlySpend * 12) / 365);

// ───────────────────────── Onboarding / mercado / IOL ─────────────────────────
const IOL_T0 = 3500;
const DECLARED_CASH = 120000000;
const startingBalance = IOL_T0 + DECLARED_CASH;

const policy: TreasuryPolicy = {
  cushionDays: 45,
  allowedInstruments: ["efectivo", "caucion", "fci_mm"],
  maxCaucionDays: 30,
  maxPerOperation: 150000,
  fciMoneyMarketAsset: "PRCPPEB",
  fciEstimatedTna: 0.28,
  scenarioMargin: 0.05,
};
const onboarding: Onboarding = {
  company: { name: "Distribuidora del Sur SRL", cuit: "30-71234567-8", sector: "Distribución mayorista de alimentos", declaredCash: DECLARED_CASH },
  policy,
  completedAt: "2026-12-12T13:05:00-03:00",
};
const status: IolStatus = {
  connected: true,
  mock: false,
  accessMode: "confirm",
  balance: { t0: IOL_T0, t1: 0, t2: 0, t3: 0, availableForWithdrawal: IOL_T0 },
};
const QUOTES: [number, number][] = [[1, 0.29], [7, 0.30], [14, 0.31], [30, 0.32]];
const market: MarketSnapshot = {
  fetchedAt: "2026-12-12T13:10:00-03:00",
  caucion: QUOTES.map(([days, tna]) => ({ days, dueDate: addDays(SETTLE, days), tna, minAmount: 100000 })),
  fallbackTna: 0.30,
  fci: [
    { asset: "PRCPPEB", description: "Premier Renta Corto Plazo En Pesos", fciType: "plazo_fijo_pesos", currency: "ARS", operable: true },
    { asset: "ADRDOLA", description: "Adcap Ahorro Pesos Fondo De Dinero", fciType: "plazo_fijo_pesos", currency: "ARS", operable: true },
    { asset: "BAVPESA", description: "FCI MABRA BAVSA PESOS PLUS", fciType: "plazo_fijo_pesos", currency: "ARS", operable: true },
  ],
};
const tnaFor = (days: number) => [...QUOTES].reverse().find(([d]) => d <= days)?.[1] ?? QUOTES[0][1];

// ───────────────────────── Análisis ─────────────────────────
const daily: DailyBalance[] = [];
let bal = startingBalance;
for (let i = 0; i < HORIZON; i++) {
  const d = addDays(AS_OF, i);
  const inflow = events.filter((e) => e.businessDate === d && e.type === "ingreso").reduce((s, e) => s + e.amount, 0);
  const outflow = events.filter((e) => e.businessDate === d && e.type === "egreso").reduce((s, e) => s + e.amount, 0);
  bal += inflow - outflow;
  daily.push({ date: d, isBusinessDay: isBiz(d), inflow, outflow, balance: bal });
}
const minDay = daily.reduce((m, x) => (x.balance < m.balance ? x : m), daily[0]);
const inflows = daily.reduce((s, x) => s + x.inflow, 0);
const outflows = daily.reduce((s, x) => s + x.outflow, 0);
const avgIngresos = Math.round(FLOW.reduce((s, f) => s + f.ingresos, 0) / FLOW.length);
const categories: CategorySummary[] = [
  ...CATS.map((c): CategorySummary => {
    const avg = Math.round(FLOW.reduce((s, f) => s + f.gastos[c], 0) / FLOW.length);
    return { category: c, type: "egreso", monthlyAverage: avg, share: round4(avg / monthlySpend) };
  }),
  { category: "ingresos", type: "ingreso", monthlyAverage: avgIngresos, share: 1 },
];
const analysis: Analysis = {
  asOf: AS_OF,
  horizonDays: HORIZON,
  startingBalance,
  dailyAverageSpend,
  events,
  daily,
  categories,
  totals: { inflows, outflows, net: inflows - outflows },
  minBalance: { date: minDay.date, amount: minDay.balance },
  shortfalls: daily.filter((x) => x.balance < 0).map((x) => ({ date: x.date, amount: x.balance })),
  bigOutflows: events.filter((e) => e.type === "egreso" && e.amount > monthlySpend * 0.2),
};

// ───────────────────────── Plan ─────────────────────────
const fmt = (n: number) => "$" + n.toLocaleString("es-AR");
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const interest = (amount: number, tna: number, days: number) => Math.round((amount * tna * days) / 365);

const cushion = dailyAverageSpend * policy.cushionDays;
const DEMO_CAUCION = 100000;
const DEMO_FCI = 50000;

// Grupos de egresos que cubre la escalera (dentro del plazo máximo de 30 días).
const egresos = events.filter((e) => e.type === "egreso");
const groups: CashEvent[][] = [];
for (const e of egresos) {
  const g = groups[groups.length - 1];
  if (g && g[0].businessDate === e.businessDate) g.push(e);
  else groups.push([e]);
}
const ladder: Suggestion[] = [];
const covered = new Set<string>();
let n = 0;
for (const g of groups) {
  const end = prevBiz(g[0].businessDate);
  const days = daysBetween(SETTLE, end);
  if (days < 1 || days > policy.maxCaucionDays) continue;
  const total = g.reduce((s, e) => s + e.amount, 0);
  const tna = tnaFor(days);
  const names = g.map((e) => `${e.concept} del ${dm(e.date)}`).join(" y ");
  g.forEach((e) => covered.add(e.id));
  const isDemo = days === 7;
  const big = isDemo ? total - DEMO_CAUCION : total;
  n++;
  ladder.push({
    id: `sug-caucion-${n}`,
    layer: "reserva",
    instrument: "caucion",
    amount: big,
    startDate: AS_OF,
    endDate: end,
    days,
    tna,
    tnaSource: "iol",
    estimatedInterest: interest(big, tna, days),
    covers: g.map((e) => e.id),
    reason: "COVERS_PAYMENT",
    reasonText: `Caución a ${days} días que vence el ${dm(end)}, al menos un día hábil antes de ${names} (${fmt(total)}).`,
  });
  if (isDemo) {
    ladder.push({
      id: `sug-caucion-${n}-demo`,
      layer: "reserva",
      instrument: "caucion",
      amount: DEMO_CAUCION,
      startDate: AS_OF,
      endDate: end,
      days,
      tna,
      tnaSource: "iol",
      estimatedInterest: interest(DEMO_CAUCION, tna, days),
      covers: g.map((e) => e.id),
      reason: "SPLIT_BY_LIMIT",
      reasonText: `Primer tramo de ${fmt(DEMO_CAUCION)} de la caución para ${names}, partida por el tope por operación de ${fmt(policy.maxPerOperation)}. Ejecutable hoy.`,
      operationId: "op-caucion-7d",
    });
  }
}
const ladderTotal = ladder.reduce((s, x) => s + x.amount, 0);

// Egresos fuera del alcance de la escalera: se cubren con el neto futuro; lo que falte queda en FCI.
let run = 0, worst = 0;
for (const e of events) {
  if (covered.has(e.id)) continue;
  run += e.type === "ingreso" ? e.amount : -e.amount;
  worst = Math.min(worst, run);
}
const futureNeed = -worst;
const surplus = startingBalance - cushion - ladderTotal - futureNeed;
const surplusDays = policy.maxCaucionDays;
const surplusEnd = addDays(SETTLE, surplusDays);
const tnaFci = policy.fciEstimatedTna;
const laterPayments = egresos.filter((e) => !covered.has(e.id));

const suggestions: Suggestion[] = [
  {
    id: "sug-colchon",
    layer: "liquidez",
    instrument: "fci_mm",
    amount: cushion - DEMO_FCI,
    startDate: AS_OF,
    tna: tnaFci,
    tnaSource: "estimada",
    estimatedInterest: interest(cushion - DEMO_FCI, tnaFci, 30),
    covers: [],
    reason: "CUSHION",
    reasonText: `Colchón de ${policy.cushionDays} días de gasto (${fmt(dailyAverageSpend)} por día) en el FCI money market PRCPPEB, con rescate en el día.`,
  },
  {
    id: "sug-colchon-demo",
    layer: "liquidez",
    instrument: "fci_mm",
    amount: DEMO_FCI,
    startDate: AS_OF,
    tna: tnaFci,
    tnaSource: "estimada",
    estimatedInterest: interest(DEMO_FCI, tnaFci, 30),
    covers: [],
    reason: "SPLIT_BY_LIMIT",
    reasonText: `Primer tramo de ${fmt(DEMO_FCI)} del colchón en PRCPPEB, partido por el tope por operación. Ejecutable hoy.`,
    operationId: "op-fci-prcppeb",
  },
  ...ladder,
  {
    id: "sug-reserva-fci",
    layer: "reserva",
    instrument: "fci_mm",
    amount: futureNeed,
    startDate: AS_OF,
    endDate: laterPayments[0]?.businessDate,
    tna: tnaFci,
    tnaSource: "estimada",
    estimatedInterest: interest(futureNeed, tnaFci, 30),
    covers: laterPayments.map((e) => e.id),
    reason: "COVERS_PAYMENT",
    reasonText: `Reserva en FCI para los pagos que están a más de ${policy.maxCaucionDays} días, neta de las cobranzas previstas. Se pasa a caución a medida que entren en plazo.`,
  },
  {
    id: "sug-excedente",
    layer: "excedente",
    instrument: "caucion",
    amount: surplus,
    startDate: AS_OF,
    endDate: surplusEnd,
    days: surplusDays,
    tna: tnaFor(surplusDays),
    tnaSource: "iol",
    estimatedInterest: interest(surplus, tnaFor(surplusDays), surplusDays),
    covers: [],
    reason: "SURPLUS",
    reasonText: `Excedente que no hace falta en los próximos ${HORIZON} días: caución al plazo máximo de ${surplusDays} días, renovable.`,
  },
];
const layers = { liquidez: cushion, reserva: ladderTotal + futureNeed, excedente: surplus };
const invested = suggestions.reduce((s, x) => s + x.amount, 0);
const wTna = suggestions.reduce((s, x) => s + x.amount * (x.tna ?? 0), 0) / invested;
const proj = (tna: number, m: number) => Math.round(invested * ((1 + tna / 12) ** m - 1));
const projection: ProjectionPoint[] = ([3, 6, 12] as const).map((months) => ({
  months,
  pessimistic: proj(wTna - policy.scenarioMargin, months),
  base: proj(wTna, months),
  optimistic: proj(wTna + policy.scenarioMargin, months),
}));

const t = (h: string) => `2026-12-12T${h}-03:00`;
const opCaucion: ProposedOperation = {
  id: "op-caucion-7d", kind: "caucion", amount: DEMO_CAUCION, days: 7, source: "plan",
  suggestionId: ladder.find((x) => x.operationId)?.id, status: "proposed",
  history: [{ at: t("13:12:00"), status: "proposed", note: "Generada por el plan" }],
};
const opFci: ProposedOperation = {
  id: "op-fci-prcppeb", kind: "fci_subscription", amount: DEMO_FCI, asset: "PRCPPEB", source: "plan",
  suggestionId: "sug-colchon-demo", status: "proposed",
  history: [{ at: t("13:12:00"), status: "proposed", note: "Generada por el plan" }],
};
const plan: Plan = {
  id: "plan-2026-12-12-001",
  createdAt: t("13:12:00"),
  asOf: AS_OF,
  coveredDays: Math.floor((cushion + layers.reserva + surplus) / dailyAverageSpend),
  layers,
  suggestions,
  ladder: suggestions.filter((s) => s.instrument === "caucion"),
  payments: egresos,
  projection,
  projectionDisclaimer: "estimación, no garantía",
  warnings: [
    "Hoy es sábado: las cauciones se colocan el lunes 14/12 y los plazos se cuentan desde ese día.",
    `Las operaciones de la demo están limitadas a ${fmt(policy.maxPerOperation)}: solo se ejecutan hoy los primeros tramos.`,
  ],
  operations: [opCaucion, opFci],
};

// ───────────────────────── Operaciones (distintos estados) ─────────────────────────
const fciValidation: ValidationResult = {
  flow: "confirmation",
  confirmationUrl: "https://mcp.invertironline.com/confirm/9f3c2a71-ejemplo",
  expiresAt: t("13:30:00"),
  fees: 0,
  settlementDate: "2026-12-14",
  netAmount: DEMO_FCI,
  raw: { confirmation_url: "https://mcp.invertironline.com/confirm/9f3c2a71-ejemplo", expires_at: "2026-12-12T16:30:00Z", expires_in: 900 },
};
const operations: ProposedOperation[] = [
  opCaucion,
  {
    ...opFci,
    status: "awaiting_confirmation",
    validation: fciValidation,
    confirmation: { url: fciValidation.confirmationUrl!, expiresAt: fciValidation.expiresAt! },
    history: [...opFci.history, { at: t("13:15:00"), status: "awaiting_confirmation", note: "validate_fci_subscription OK: link de confirmación" }],
  },
  {
    id: "op-caucion-1d-prueba", kind: "caucion", amount: 100000, days: 1, source: "plan", status: "executed",
    validation: { flow: "confirmation", confirmationUrl: "https://mcp.invertironline.com/confirm/1a2b3c4d-ejemplo", expiresAt: t("12:55:00"), fees: 45, settlementDate: "2026-12-14", netAmount: 100000, raw: { confirmation_url: "https://mcp.invertironline.com/confirm/1a2b3c4d-ejemplo", expires_in: 900 } },
    confirmation: { url: "https://mcp.invertironline.com/confirm/1a2b3c4d-ejemplo", expiresAt: t("12:55:00") },
    iolTransactionId: 84512377,
    history: [
      { at: t("12:38:00"), status: "proposed" },
      { at: t("12:40:00"), status: "awaiting_confirmation" },
      { at: t("12:46:00"), status: "executed", note: "Confirmada en IOL; get_order_status: terminada" },
    ],
  },
  {
    id: "op-fci-rechazada", kind: "fci_subscription", amount: 120000, asset: "BAVPESA", source: "plan", status: "rejected",
    history: [
      { at: t("12:20:00"), status: "proposed" },
      { at: t("12:21:00"), status: "rejected", note: "IOL rechazó la validación: fuera del horario de suscripción del fondo" },
    ],
  },
  {
    id: "op-guardian-rescate", kind: "fci_redemption", asset: "PRCPPEB", quantity: 100, source: "guardian", status: "proposed",
    history: [{ at: t("13:20:00"), status: "proposed", note: "Rescate propuesto por el guardián (imprevisto de $5.000.000)" }],
  },
];

// ───────────────────────── Guardián ─────────────────────────
const IMPREVISTO = 5000000;
const G_DATE = "2026-12-14"; // "mañana" (domingo) → primer día hábil
const rescate = IMPREVISTO - IOL_T0;
const minAfter = daily.filter((x) => x.date >= G_DATE).reduce((m, x) => (x.balance < m.balance ? x : m));
const guardian: GuardianResult = {
  covered: true,
  shortfall: 0,
  actions: [
    { order: 1, source: "efectivo_t0", amount: IOL_T0, availableOn: G_DATE, arrivesInTime: true, cost: 0 },
    { order: 2, source: "fci_rescate", amount: rescate, availableOn: G_DATE, arrivesInTime: true, cost: interest(rescate, tnaFci, 2), operationId: "op-guardian-rescate" },
  ],
  newMinBalance: { date: minAfter.date, amount: minAfter.balance - IMPREVISTO },
  untouchedCauciones: plan.ladder.map((s) => s.id),
  message: `Alcanza: se usan ${fmt(IOL_T0)} de efectivo en IOL y se rescatan ${fmt(rescate)} del FCI PRCPPEB, que llegan el ${dm(G_DATE)} si el rescate se pide antes de las 15:00. No se toca ninguna caución.`,
};

// ───────────────────────── Explicación ─────────────────────────
const base12 = projection[2];
const explain: ExplainResponse = {
  planId: plan.id,
  model: "claude-sonnet-5-5",
  explanation: [
    `**Tenés ${plan.coveredDays} días de gastos cubiertos.**`,
    "",
    `- **Liquidez (${fmt(layers.liquidez)}):** un colchón de ${policy.cushionDays} días de gasto en el FCI money market PRCPPEB, para imprevistos.`,
    `- **Reserva (${fmt(layers.reserva)}):** una escalera de cauciones que vence siempre un día hábil antes de cada pago: aguinaldo, impuestos, proveedores y sueldos.`,
    `- **Excedente (${fmt(layers.excedente)}):** lo que no hace falta en los próximos ${HORIZON} días va a caución a ${surplusDays} días.`,
    "",
    `A 12 meses, el rendimiento estimado va de ${fmt(base12.pessimistic)} a ${fmt(base12.optimistic)} (*estimación, no garantía*).`,
    "",
    "Hoy se pueden ejecutar 2 operaciones chicas; cada una requiere tu confirmación en IOL.",
  ].join("\n"),
};

// ───────────────────────── Uploads ─────────────────────────
const calendarUpload: CalendarUploadResult = { rows: calendarRows, errors: [], saved: true };
const calendarUploadErrors: CalendarUploadResult = {
  rows: calendarRows.filter((r) => ![3, 5, 7].includes(r.rowNumber)),
  errors: [
    { rowNumber: 3, column: "monto", message: "El monto \"dos millones y medio\" no es un número. Usá solo dígitos, sin puntos ni signo $." },
    { rowNumber: 5, column: "tipo", message: "El tipo \"salida\" no es válido: tiene que ser \"ingreso\" o \"egreso\"." },
    { rowNumber: 7, column: "fecha", message: "La fecha \"31/02/2027\" no existe. Usá el formato AAAA-MM-DD." },
  ],
  saved: false,
};
const flowUpload: FlowUploadResult = { status: "ok", rows: FLOW, errors: [], saved: true };
const proposal: ColumnMappingProposal = {
  sourceColumns: WEIRD,
  mapping: { "Período": "mes", "Ventas cobradas": "ingresos", "Haberes": "sueldos", "Compras mercadería": "proveedores", "AFIP/ARCA": "impuestos", "Alquiler local": "alquiler", "Varios": "otros" },
  confidence: { "Período": 0.97, "Ventas cobradas": 0.9, "Haberes": 0.88, "Compras mercadería": 0.85, "AFIP/ARCA": 0.93, "Alquiler local": 0.96, "Varios": 0.62 },
};
const flowNeedsMapping: FlowUploadResult = { status: "needs_mapping", proposal, uploadId: "upl_7c1e9a42", errors: [], saved: false };

// ───────────────────────── Audit ─────────────────────────
const audit: AuditEntry[] = [
  { at: t("13:20:00"), action: "guardian", operationId: "op-guardian-rescate", params: { amount: IMPREVISTO, date: G_DATE, concept: "Pago imprevisto" }, response: { covered: true, shortfall: 0 }, reason: "Imprevisto cargado por el usuario" },
  { at: t("13:15:00"), action: "validate", operationId: "op-fci-prcppeb", params: { tool: "validate_fci_subscription", asset: "PRCPPEB", amount: DEMO_FCI }, response: fciValidation.raw, reason: "Clic en Preparar" },
  { at: t("13:12:00"), action: "propose", params: { planId: plan.id }, response: { operations: [opCaucion.id, opFci.id] }, reason: "Plan recalculado" },
  { at: t("12:46:00"), action: "status", operationId: "op-caucion-1d-prueba", params: { tool: "get_order_status", transaction_id: 84512377 }, response: { status: "terminada" }, reason: "Clic en Verificar estado" },
  { at: t("12:40:00"), action: "validate", operationId: "op-caucion-1d-prueba", params: { tool: "validate_caucion", amount: 100000, days: 1 }, response: { confirmation_url: "https://mcp.invertironline.com/confirm/1a2b3c4d-ejemplo", expires_in: 900 }, reason: "Clic en Preparar" },
  { at: t("12:30:00"), action: "upload", params: { file: "calendario.xlsx" }, response: { rows: calendarRows.length, errors: 0 }, reason: "Carga del calendario" },
];

// ───────────────────────── Escribir ─────────────────────────
const out: Record<string, unknown> = {
  "iol-status": status,
  market,
  onboarding,
  "onboarding-defaults": policy,
  "calendar-upload": calendarUpload,
  "calendar-upload-errors": calendarUploadErrors,
  "flow-upload": flowUpload,
  "flow-upload-needs-mapping": flowNeedsMapping,
  analysis,
  plan,
  operations,
  guardian,
  explain,
  audit,
};
for (const [name, v] of Object.entries(out)) fs.writeFileSync(path.join(API, `${name}.json`), JSON.stringify(v, null, 2) + "\n");
console.log(`OK: ${Object.keys(out).length} JSON en ${path.relative(ROOT, API)}; ${events.length} eventos; min ${fmt(minDay.balance)} el ${minDay.date}; coveredDays ${plan.coveredDays}`);

// ───────────────────────── helpers ─────────────────────────
function writeXlsx(file: string, sheet: string, aoa: (string | number)[][]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheet);
  fs.writeFileSync(path.join(SAMPLES, file), XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
function round4(x: number) { return Math.round(x * 10000) / 10000; }

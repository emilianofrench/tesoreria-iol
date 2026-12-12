/**
 * Verifica en runtime los JSON de data/samples/api contra las reglas de lib/contracts.ts
 * (los tipos ya se chequean en compilación en scripts/make-samples.ts).
 *
 *   npx tsx scripts/check-samples.ts
 */
import fs from "node:fs";
import path from "node:path";
import type {
  Analysis, AuditEntry, CalendarUploadResult, ExplainResponse, FlowUploadResult, GuardianResult,
  IolStatus, MarketSnapshot, Onboarding, Plan, ProposedOperation, Suggestion, TreasuryPolicy,
} from "../lib/contracts";

const API = path.resolve(__dirname, "../data/samples/api");
const load = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(API, `${name}.json`), "utf8")) as T;

const errors: string[] = [];
const check = (ok: boolean, msg: string) => { if (!ok) errors.push(msg); };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isIso = (d: unknown) => typeof d === "string" && ISO.test(d) && !Number.isNaN(Date.parse(d));
const isInt = (n: unknown) => typeof n === "number" && Number.isInteger(n);
const oneOf = <T extends string>(v: unknown, vals: readonly T[]) => typeof v === "string" && (vals as readonly string[]).includes(v);
const isBiz = (d: string, hol: Set<string>) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !hol.has(d); };

const INSTRUMENTS = ["efectivo", "caucion", "fci_mm", "fci_rf", "bono"] as const;
const LAYERS = ["liquidez", "reserva", "excedente"] as const;
const REASONS = ["CUSHION", "COVERS_PAYMENT", "SURPLUS", "BELOW_IOL_MINIMUM", "INSTRUMENT_NOT_ALLOWED", "SPLIT_BY_LIMIT"] as const;
const OP_STATUS = ["proposed", "validated", "awaiting_confirmation", "sent", "executed", "rejected", "expired"] as const;
const OP_KIND = ["caucion", "fci_subscription", "fci_redemption"] as const;
const CANON = ["mes", "ingresos", "sueldos", "proveedores", "impuestos", "alquiler", "otros", "ignorar"] as const;

/** Todos los campos de monto conocidos deben ser enteros. */
const AMOUNT_KEYS = new Set(["amount", "monto", "balance", "inflow", "outflow", "startingBalance", "dailyAverageSpend", "monthlyAverage",
  "inflows", "outflows", "net", "estimatedInterest", "pessimistic", "base", "optimistic", "liquidez", "reserva", "excedente",
  "shortfall", "cost", "declaredCash", "maxPerOperation", "minAmount", "t0", "t1", "t2", "t3", "availableForWithdrawal", "fees", "netAmount", "ingresos"]);
const DATE_KEYS = new Set(["date", "businessDate", "fecha", "asOf", "startDate", "endDate", "dueDate", "settlementDate", "availableOn"]);
function walk(file: string, v: unknown, p: string) {
  if (Array.isArray(v)) return v.forEach((x, i) => walk(file, x, `${p}[${i}]`));
  if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      if (k === "raw") continue;
      if (AMOUNT_KEYS.has(k) && typeof x === "number") check(isInt(x), `${file}: ${p}.${k} no es entero (${x})`);
      if (DATE_KEYS.has(k) && x !== undefined) check(isIso(x), `${file}: ${p}.${k} no es fecha ISO (${String(x)})`);
      if (k === "gastos" && x && typeof x === "object") Object.entries(x).forEach(([c, m]) => check(isInt(m), `${file}: ${p}.gastos.${c} no es entero`));
      walk(file, x, `${p}.${k}`);
    }
  }
}
for (const f of fs.readdirSync(API).filter((f) => f.endsWith(".json"))) walk(f, JSON.parse(fs.readFileSync(path.join(API, f), "utf8")), "$");

// ── Datos ──
const status = load<IolStatus>("iol-status");
const market = load<MarketSnapshot>("market");
const onboarding = load<Onboarding>("onboarding");
const defaults = load<TreasuryPolicy>("onboarding-defaults");
const cal = load<CalendarUploadResult>("calendar-upload");
const calErr = load<CalendarUploadResult>("calendar-upload-errors");
const flow = load<FlowUploadResult>("flow-upload");
const flowMap = load<FlowUploadResult>("flow-upload-needs-mapping");
const analysis = load<Analysis>("analysis");
const plan = load<Plan>("plan");
const ops = load<ProposedOperation[]>("operations");
const guardian = load<GuardianResult>("guardian");
const explain = load<ExplainResponse>("explain");
const audit = load<AuditEntry[]>("audit");
const policy = onboarding.policy;
const MAX_OPERATION_ARS = 150000; // tope de la demo
const cap = Math.min(policy.maxPerOperation, MAX_OPERATION_ARS);
const HOL = new Set(["2026-12-25", "2027-01-01", "2027-02-08", "2027-02-09"]);

// IOL / mercado / onboarding
check(oneOf(status.accessMode, ["automatic", "confirm", "read_only", "unknown"]), "iol-status: accessMode inválido");
market.caucion.forEach((q) => check(q.tna === null || (q.tna > 0 && q.tna < 1), `market: tna fuera de rango (${q.days}d)`));
market.fci.forEach((f) => check(oneOf(f.currency, ["ARS", "USD"]) && oneOf(f.fciType, ["plazo_fijo_pesos", "renta_fija_pesos", "renta_fija_dolares", "renta_mixta_pesos", "renta_variable_pesos"]), `market: FCI ${f.asset} inválido`));
check(policy.allowedInstruments.every((i) => oneOf(i, INSTRUMENTS)), "onboarding: instrumento inválido");
check(market.fci.some((f) => f.asset === policy.fciMoneyMarketAsset), "onboarding: fciMoneyMarketAsset no está en market.fci");
check(JSON.stringify(defaults) === JSON.stringify(policy), "onboarding-defaults distinto de onboarding.policy");

// Uploads
check(cal.saved && cal.errors.length === 0, "calendar-upload: debería estar guardado y sin errores");
cal.rows.forEach((r) => check(oneOf(r.tipo, ["ingreso", "egreso"]) && oneOf(r.recurrencia, ["unica", "mensual", "quincenal"]) && r.monto > 0, `calendar-upload: fila ${r.rowNumber} inválida`));
check(!calErr.saved && calErr.errors.length > 0, "calendar-upload-errors: con errores no se guarda");
check(flow.status === "ok" && flow.saved && (flow.rows?.length ?? 0) > 0, "flow-upload: debería ser ok");
check(flowMap.status === "needs_mapping" && !flowMap.saved && !!flowMap.uploadId && !!flowMap.proposal, "flow-upload-needs-mapping inválido");
if (flowMap.proposal) {
  const p = flowMap.proposal;
  p.sourceColumns.forEach((c) => {
    check(oneOf(p.mapping[c], CANON), `mapping: ${c} sin columna canónica válida`);
    check(p.confidence[c] >= 0 && p.confidence[c] <= 1, `mapping: confianza de ${c} fuera de 0..1`);
  });
}

// Análisis
check(analysis.daily.length === analysis.horizonDays, "analysis: daily no tiene horizonDays días");
check(analysis.daily[0]?.date === analysis.asOf, "analysis: daily no empieza en asOf");
check(analysis.startingBalance === (status.balance?.t0 ?? 0) + onboarding.company.declaredCash, "analysis: startingBalance ≠ T0 + caja declarada");
let bal = analysis.startingBalance;
const evById = new Map(analysis.events.map((e) => [e.id, e]));
analysis.daily.forEach((d) => {
  bal += d.inflow - d.outflow;
  check(d.balance === bal, `analysis: saldo no cierra el ${d.date}`);
  check(d.isBusinessDay === isBiz(d.date, HOL), `analysis: isBusinessDay mal el ${d.date}`);
  const evs = analysis.events.filter((e) => e.businessDate === d.date);
  check(evs.filter((e) => e.type === "ingreso").reduce((s, e) => s + e.amount, 0) === d.inflow, `analysis: inflow ≠ eventos el ${d.date}`);
  check(evs.filter((e) => e.type === "egreso").reduce((s, e) => s + e.amount, 0) === d.outflow, `analysis: outflow ≠ eventos el ${d.date}`);
});
analysis.events.forEach((e) => {
  check(isBiz(e.businessDate, HOL), `analysis: ${e.id} businessDate no hábil`);
  check(e.type === "egreso" ? e.businessDate <= e.date : e.businessDate >= e.date, `analysis: ${e.id} corrida en la dirección equivocada`);
});
const min = analysis.daily.reduce((m, x) => (x.balance < m.balance ? x : m));
check(analysis.minBalance.amount === min.balance && analysis.minBalance.date === min.date, "analysis: minBalance mal");
check(analysis.totals.net === analysis.totals.inflows - analysis.totals.outflows, "analysis: totals.net mal");
check(analysis.shortfalls.length === analysis.daily.filter((d) => d.balance < 0).length, "analysis: shortfalls mal");

// Plan
const checkSug = (s: Suggestion) => {
  check(oneOf(s.layer, LAYERS) && oneOf(s.instrument, INSTRUMENTS) && oneOf(s.reason, REASONS) && oneOf(s.tnaSource, ["iol", "fallback", "estimada"]), `plan: ${s.id} con enum inválido`);
  check(policy.allowedInstruments.includes(s.instrument), `plan: ${s.id} usa un instrumento no permitido`);
  check(s.amount > 0, `plan: ${s.id} con monto ≤ 0`);
  if (s.instrument === "caucion") {
    check(!!s.endDate && !!s.days && s.days >= 1 && s.days <= policy.maxCaucionDays, `plan: ${s.id} plazo fuera de política`);
    check(s.amount >= 100000, `plan: ${s.id} por debajo del mínimo IOL`);
    for (const id of s.covers) {
      const ev = evById.get(id);
      check(!!ev, `plan: ${s.id} cubre un evento inexistente (${id})`);
      if (ev && s.endDate) {
        const bizBetween = [];
        for (let d = new Date(`${s.endDate}T00:00:00Z`); d.toISOString().slice(0, 10) < ev.businessDate; d.setUTCDate(d.getUTCDate() + 1)) bizBetween.push(d.toISOString().slice(0, 10));
        check(s.endDate < ev.businessDate && bizBetween.some((x) => isBiz(x, HOL)), `plan: ${s.id} no vence ≥1 día hábil antes de ${id}`);
      }
    }
  }
  if (s.operationId) check(s.amount <= cap, `plan: ${s.id} ejecutable supera el tope`);
};
plan.suggestions.forEach(checkSug);
check(plan.ladder.every((l) => l.instrument === "caucion" && plan.suggestions.some((s) => s.id === l.id)), "plan: ladder no es subconjunto de cauciones");
const layerSum = (l: string) => plan.suggestions.filter((s) => s.layer === l).reduce((a, s) => a + s.amount, 0);
LAYERS.forEach((l) => check(layerSum(l) === plan.layers[l], `plan: layers.${l} ≠ suma de sugerencias`));
check(plan.layers.liquidez >= policy.cushionDays * analysis.dailyAverageSpend, "plan: no respeta el colchón");
check(plan.layers.liquidez + plan.layers.reserva + plan.layers.excedente <= analysis.startingBalance, "plan: invierte más que el saldo");
check(plan.projectionDisclaimer === "estimación, no garantía", "plan: falta el disclaimer");
plan.projection.forEach((p) => check(p.pessimistic < p.base && p.base < p.optimistic, `plan: proyección ${p.months}m no ordenada`));
check(plan.payments.every((p) => p.type === "egreso"), "plan: payments con ingresos");

// Operaciones
const allOps = [...plan.operations, ...ops];
allOps.forEach((o) => {
  check(oneOf(o.kind, OP_KIND) && oneOf(o.status, OP_STATUS) && oneOf(o.source, ["plan", "guardian"]), `ops: ${o.id} con enum inválido`);
  if (o.amount !== undefined) check(o.amount <= cap, `ops: ${o.id} supera el tope (${o.amount})`);
  if (o.kind === "caucion") check((o.amount ?? 0) >= 100000 && !!o.days, `ops: ${o.id} caución sin monto/plazo válidos`);
  if (o.status === "awaiting_confirmation") check(!!o.confirmation?.url && !!o.validation, `ops: ${o.id} sin link de confirmación`);
  check(o.history.length > 0 && o.history[o.history.length - 1].status === o.status, `ops: ${o.id} history no termina en el estado actual`);
});
check(plan.operations.every((o) => o.status === "proposed"), "plan: operations deberían estar en proposed");
check(new Set(ops.map((o) => o.status)).size >= 4, "operations: faltan estados distintos");

// Guardián
const cauciones = new Set(plan.ladder.map((s) => s.id));
check(guardian.actions.every((a, i) => a.order === i + 1 && oneOf(a.source, ["efectivo_t0", "fci_rescate", "excedente_libre"])), "guardian: acciones mal ordenadas");
check(guardian.untouchedCauciones.every((id) => cauciones.has(id)), "guardian: untouchedCauciones no son cauciones del plan");
check(guardian.actions.every((a) => !a.operationId || ops.some((o) => o.id === a.operationId)), "guardian: operationId inexistente");
check(!guardian.covered || guardian.shortfall === 0, "guardian: covered con shortfall");

// Explicación y audit
check(explain.planId === plan.id, "explain: planId distinto");
audit.forEach((a, i) => {
  check(oneOf(a.action, ["propose", "validate", "send", "status", "guardian", "upload", "policy"]), `audit[${i}]: action inválida`);
  if (i > 0) check(a.at <= audit[i - 1].at, "audit: no está ordenado de más reciente a más antiguo");
});

if (errors.length) {
  console.error(`✗ ${errors.length} problemas:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log("✓ data/samples/api: todos los chequeos OK");

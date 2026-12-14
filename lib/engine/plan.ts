import type {
  Ars, Analysis, CashEvent, CaucionQuote, IsoDate, MarketSnapshot, Plan, ProposedOperation, Suggestion, TreasuryPolicy,
} from "@/lib/contracts";
import {
  addDays, businessDaysBetween, diffDays, isBusinessDay, onOrNextBusinessDay, onOrPrevBusinessDay, prevBusinessDay, type Holidays,
} from "./businessDays";
import { ars, fecha, pct } from "./format";
import { project } from "./projection";

export interface PlanInput {
  analysis: Analysis;
  policy: TreasuryPolicy;
  market: MarketSnapshot;
  maxOperationArs: Ars;
  holidays: Holidays;
  /** Saldo T0 real en IOL: si las operaciones de hoy lo superan, se avisa. */
  iolAvailableT0?: Ars;
  /** TNA real del FCI money market (cuotaparte de IOL); si no hay, policy.fciEstimatedTna. */
  fciTna?: number;
  /** Plan "Más rendimiento": el excedente va a este FCI de renta fija en vez de caución o money market. */
  surplusFund?: { asset: string; name: string; tna: number };
  now?: string;
}

/** Egresos a ≤ GROUP_BUSINESS_DAYS hábiles del primero del grupo van en la misma caución. */
export const GROUP_BUSINESS_DAYS = 3;

export function pickQuote(market: MarketSnapshot, days: number): CaucionQuote | undefined {
  return [...market.caucion].sort((a, b) => Math.abs(a.days - days) - Math.abs(b.days - days) || a.days - b.days)[0];
}

export function groupPayments(events: CashEvent[], holidays: Holidays): CashEvent[][] {
  const groups: CashEvent[][] = [];
  for (const e of events.filter((x) => x.type === "egreso")) {
    const g = groups[groups.length - 1];
    if (g && businessDaysBetween(g[0].businessDate, e.businessDate, holidays) <= GROUP_BUSINESS_DAYS) g.push(e);
    else groups.push([e]);
  }
  return groups;
}

const interest = (amount: Ars, tna: number | null, days: number) => (tna ? Math.round((amount * tna * days) / 365) : 0);

export function buildPlan(input: PlanInput): Plan {
  const { analysis, policy, market, holidays } = input;
  const asOf = analysis.asOf;
  const start = onOrNextBusinessDay(asOf, holidays);
  const n = analysis.daily.length;
  const B = analysis.daily.map((d) => d.balance);
  const locked = new Array<number>(n).fill(0);
  const avg = analysis.dailyAverageSpend;
  const cushion = Math.round(policy.cushionDays * avg);
  const allowCaucion = policy.allowedInstruments.includes("caucion");
  const fciAsset = policy.allowedInstruments.includes("fci_mm") ? policy.fciMoneyMarketAsset : undefined;
  const fciName = market.fci.find((f) => f.asset === fciAsset)?.description ?? fciAsset ?? "";
  const opCap = Math.min(policy.maxPerOperation, input.maxOperationArs);
  const mmTna = input.fciTna ?? policy.fciEstimatedTna;
  const mmSrc: Suggestion["tnaSource"] = input.fciTna !== undefined ? "iol" : "estimada";
  const rf = input.surplusFund;
  const minCaucion = Math.max(0, ...market.caucion.map((q) => q.minAmount));
  const warnings: string[] = [];
  const suggestions: Suggestion[] = [];
  let usedFallback = false;
  let seq = 0;

  const idx = (d: IsoDate) => Math.min(n, Math.max(0, diffDays(asOf, d)));
  /** Lo que se puede inmovilizar hasta `end` sin bajar del colchón ningún día anterior. */
  const lockable = (end: IsoDate) => {
    const k = idx(end);
    let m = Infinity;
    for (let i = 0; i < Math.max(1, k); i++) m = Math.min(m, B[i] - cushion - locked[i]);
    return Math.max(0, Math.floor(m));
  };
  const lock = (amount: Ars, end: IsoDate) => {
    for (let i = 0; i < Math.max(1, idx(end)); i++) locked[i] += amount;
  };
  const rate = (days: number) => {
    const q = pickQuote(market, days);
    const tna = q?.tna ?? market.fallbackTna;
    if (q?.tna == null) usedFallback = true;
    return { tna, tnaSource: (q?.tna == null ? "fallback" : "iol") as "iol" | "fallback", min: q?.minAmount ?? minCaucion };
  };
  const capDays = (end: IsoDate) => {
    let e = end;
    let renew = false;
    if (diffDays(start, e) > policy.maxCaucionDays) {
      e = onOrPrevBusinessDay(addDays(start, policy.maxCaucionDays), holidays);
      renew = true;
    }
    return { end: e, days: diffDays(start, e), renew };
  };
  const addCaucion = (layer: "reserva" | "excedente", amount: Ars, end: IsoDate, days: number, covers: string[], text: string) => {
    const r = rate(days);
    suggestions.push({
      id: `s${++seq}`, layer, instrument: "caucion", amount, startDate: start, endDate: end, days,
      tna: r.tna, tnaSource: r.tnaSource, estimatedInterest: interest(amount, r.tna, days), covers,
      reason: layer === "reserva" ? "COVERS_PAYMENT" : "SURPLUS", reasonText: `${text}.`,
    });
    lock(amount, end);
  };

  // 2-3. Escalera: una caución por grupo de egresos, que vence ≥ 1 día hábil antes.
  let belowMin = 0;
  if (allowCaucion) {
    // Pagos más allá del plazo máximo: una sola caución al plazo máximo que se renueva.
    const far: CashEvent[][] = [];
    for (const g of groupPayments(analysis.events, holidays)) {
      const pay = g[0].businessDate;
      const { end, days, renew } = capDays(prevBusinessDay(pay, holidays));
      if (days < 1 || end <= start) continue; // demasiado cerca: queda líquido
      if (renew) { far.push(g); continue; }
      const need = g.reduce((a, e) => a + e.amount, 0);
      const amount = Math.min(need, lockable(end));
      if (amount <= 0) continue;
      if (amount < rate(days).min) { belowMin += amount; continue; }
      const concepts = [...new Set(g.map((e) => e.concept))].join(", ");
      addCaucion("reserva", amount, end, days, g.map((e) => e.id),
        `Caución a ${days} días que vence el ${fecha(end)}, antes de ${concepts} (${fecha(pay)})`);
    }
    if (far.length) {
      const { end, days } = capDays(addDays(start, policy.maxCaucionDays));
      const events = far.flat();
      const need = events.reduce((a, e) => a + e.amount, 0);
      const amount = Math.min(need, lockable(end));
      if (amount >= rate(days).min) {
        addCaucion("reserva", amount, end, days, events.map((e) => e.id),
          `Caución a ${days} días (vence el ${fecha(end)}) para los ${events.length} pagos posteriores, del ${fecha(events[0].businessDate)} al ${fecha(events[events.length - 1].businessDate)}; al vencer se renueva por tramos que venzan antes de cada pago`);
      } else if (amount > 0) belowMin += amount;
    }
  } else {
    warnings.push("La política no permite caución: la reserva queda líquida.");
  }

  // 4. Excedente: lo que no hace falta en todo el horizonte.
  const horizonEnd = addDays(asOf, n);
  const surplus = lockable(horizonEnd);
  let surplusFci = 0;
  if (surplus > 0) {
    const { end, days } = capDays(addDays(start, policy.maxCaucionDays));
    if (rf) {
      surplusFci = surplus;
      suggestions.push({
        id: `s${++seq}`, layer: "excedente", instrument: "fci_rf", amount: surplus, startDate: start,
        tna: rf.tna, tnaSource: "iol", estimatedInterest: interest(surplus, rf.tna, 30), covers: [], reason: "SURPLUS",
        reasonText: `Excedente de ${ars(surplus)} en ${rf.name} (renta fija, ${pct(rf.tna)} TNA en los últimos 90 días según IOL): rinde más, pero la cuotaparte puede bajar algunos días y el rescate puede tardar.`,
      });
    } else if (allowCaucion && surplus >= rate(days).min) {
      // Para el excedente, bloquear todo el horizonte (es plata que no se necesita en 90 días).
      addCaucion("excedente", surplus, horizonEnd, days, [],
        `Excedente que no se necesita en ${n} días: caución a ${days} días (vence el ${fecha(end)}, se renueva)`);
      suggestions.filter((s) => s.layer === "excedente").forEach((s) => (s.endDate = end));
    } else if (fciAsset) {
      surplusFci = surplus;
      suggestions.push({
        id: `s${++seq}`, layer: "excedente", instrument: "fci_mm", amount: surplus, startDate: start,
        tna: mmTna, tnaSource: mmSrc, estimatedInterest: interest(surplus, mmTna, 30),
        covers: [], reason: allowCaucion ? "BELOW_IOL_MINIMUM" : "INSTRUMENT_NOT_ALLOWED",
        reasonText: `Excedente de ${ars(surplus)} en ${fciName} (rescate inmediato).`,
      });
    }
  }

  // 1. Colchón y liquidez.
  const liquidNow = Math.max(0, B[0] - locked[0]) - surplusFci;
  const cushionAmt = Math.min(cushion, liquidNow);
  if (cushionAmt > 0) {
    suggestions.unshift({
      id: `s${++seq}`, layer: "liquidez", instrument: fciAsset ? "fci_mm" : "efectivo", amount: cushionAmt, startDate: start,
      tna: fciAsset ? mmTna : null, tnaSource: fciAsset ? mmSrc : "estimada",
      estimatedInterest: fciAsset ? interest(cushionAmt, mmTna, 30) : 0, covers: [], reason: "CUSHION",
      reasonText: `Colchón de ${policy.cushionDays} días de gasto (${ars(cushion)})${fciAsset ? ` en ${fciName}, con rescate inmediato` : " en efectivo"}.`,
    });
  }
  const restCash = liquidNow - cushionAmt;
  if (restCash > 0) {
    suggestions.splice(cushionAmt > 0 ? 1 : 0, 0, {
      id: `s${++seq}`, layer: "liquidez", instrument: "efectivo", amount: restCash, startDate: start,
      tna: null, tnaSource: "estimada", estimatedInterest: 0, covers: [], reason: belowMin > 0 ? "BELOW_IOL_MINIMUM" : "COVERS_PAYMENT",
      reasonText: `Queda en efectivo para los pagos de los próximos días${belowMin > 0 ? " y montos menores al mínimo de caución" : ""}.`,
    });
  }

  // Advertencias.
  if (market.reference) {
    const r = market.reference;
    warnings.push(`Demo: la caución es simulada a partir de tasas reales del ${fecha(r.asOf)} (FCI money market ${pct(r.fciMmTna)} y plazo fijo ${pct(r.plazoFijoTna)} TNA, medianas; fuente ${r.source}).`);
  }
  if (usedFallback) warnings.push(`Tasas de referencia (${pct(market.fallbackTna)} TNA): IOL no informó tasa (mercado cerrado).`);
  if (!isBusinessDay(asOf, holidays)) warnings.push(`Hoy no es día hábil: las operaciones se liquidan el ${fecha(start)}.`);
  if (B[0] < cushion) warnings.push(`El saldo (${ars(B[0])}) no alcanza para el colchón de ${ars(cushion)}.`);
  else if (analysis.minBalance.amount < cushion) {
    warnings.push(`El ${fecha(analysis.minBalance.date)} el saldo proyectado (${ars(analysis.minBalance.amount)}) queda debajo del colchón de ${ars(cushion)}: no se invierte nada que haga falta antes.`);
  }
  if (analysis.shortfalls.length) warnings.push(`Falta plata el ${fecha(analysis.shortfalls[0].date)} (${ars(analysis.shortfalls[0].amount)}): no se invierte nada que haga falta antes.`);

  // 7. Operaciones ejecutables hoy (tope del servidor y mínimo de IOL).
  const now = input.now ?? new Date().toISOString();
  const operations: ProposedOperation[] = [];
  let capBelowMin = false;
  // Para operar hoy se proponen como máximo: el colchón en FCI, la primera caución de la escalera y el excedente.
  const firstReserve = suggestions.find((x) => x.instrument === "caucion" && x.layer === "reserva");
  const executable = suggestions.filter(
    (x) => x.startDate === start && (((x.instrument === "fci_mm" || x.instrument === "fci_rf") && x.layer !== "reserva") || x === firstReserve || (x.instrument === "caucion" && x.layer === "excedente")),
  );
  for (const s of executable) {
    // Se propone UN tramo ejecutable por sugerencia, con el tope del servidor; el resto se ejecuta después.
    const amount = Math.min(s.amount, opCap);
    if (s.instrument === "caucion") {
      if (amount < rate(s.days ?? 1).min) { capBelowMin = true; continue; }
      operations.push(newOp(s, { kind: "caucion", amount, days: s.days }, now));
    } else {
      operations.push(newOp(s, { kind: "fci_subscription", amount, asset: s.instrument === "fci_rf" && rf ? rf.asset : fciAsset }, now));
    }
    s.operationId = operations[operations.length - 1].id;
    if (amount < s.amount) {
      s.reason = "SPLIT_BY_LIMIT";
      s.reasonText += ` Hoy se ejecuta un tramo de ${ars(amount)} por el tope por operación (${ars(opCap)}).`;
    }
  }
  if (capBelowMin) warnings.push(`El tope por operación (${ars(opCap)}) es menor que el mínimo de caución de IOL (${ars(minCaucion)}): no se pueden ejecutar cauciones.`);
  const opsTotal = operations.reduce((a, o) => a + (o.amount ?? 0), 0);
  if (input.iolAvailableT0 !== undefined && opsTotal > input.iolAvailableT0) {
    warnings.push(`El saldo disponible en IOL (${ars(input.iolAvailableT0)}) no alcanza para todas las operaciones de hoy (${ars(opsTotal)}).`);
  }

  const sum = (l: Suggestion["layer"]) => suggestions.filter((s) => s.layer === l).reduce((a, s) => a + s.amount, 0);
  return {
    id: `plan-${asOf}-${now.replace(/\D/g, "").slice(0, 14)}`,
    createdAt: now,
    asOf,
    coveredDays: avg > 0 ? Math.floor(Math.max(0, analysis.startingBalance) / avg) : n,
    layers: { liquidez: sum("liquidez"), reserva: sum("reserva"), excedente: sum("excedente") },
    suggestions,
    ladder: suggestions.filter((s) => s.instrument === "caucion"),
    payments: analysis.events.filter((e) => e.type === "egreso"),
    projection: project(suggestions, policy),
    projectionDisclaimer: "estimación, no garantía",
    warnings,
    operations,
  };
}

function newOp(s: Suggestion, o: Pick<ProposedOperation, "kind" | "amount" | "days" | "asset">, now: string): ProposedOperation {
  return { id: `op-${s.id}`, ...o, source: "plan", suggestionId: s.id, status: "proposed", history: [{ at: now, status: "proposed" }] };
}

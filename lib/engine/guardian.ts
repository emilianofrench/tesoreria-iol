import type { Analysis, Ars, GuardianAction, GuardianRequest, GuardianResult, IsoDate, LateCollectionRequest, LateCollectionResult, Plan } from "@/lib/contracts";
import { addDays, diffDays, isBusinessDay, nextBusinessDay, onOrNextBusinessDay, onOrPrevBusinessDay, type Holidays } from "./businessDays";
import { ars, fecha } from "./format";

export interface GuardInput {
  plan: Plan;
  analysis: Analysis;
  request: GuardianRequest;
  /** Valuación actual en ARS del FCI money market (de get_portfolio, o el plan si no se ejecutó). */
  fciPosition: Ars;
  fciTna: number;
  holidays: Holidays;
  /** Hora actual en Buenos Aires (0-23): el rescate pedido antes de las 15 liquida en el día. */
  hourBA: number;
}

export const FCI_CUTOFF_HOUR = 15;
/** Días de interés que se dejan de ganar al rescatar (costo de oportunidad estimado). */
export const OPPORTUNITY_DAYS = 30;

/** Saldo líquido proyectado con el plan aplicado: saldo sin invertir − lo inmovilizado en cauciones. */
export function liquidSeries(plan: Plan, analysis: Analysis): { date: IsoDate; liquid: Ars }[] {
  const cauciones = plan.suggestions.filter((s) => s.instrument === "caucion" && s.endDate);
  return analysis.daily.map((d) => ({
    date: d.date,
    liquid: d.balance - cauciones.filter((c) => d.date < (c.endDate as IsoDate)).reduce((a, c) => a + c.amount, 0),
  }));
}

/**
 * ¿Alcanza para un pago imprevisto? Fuentes en orden de costo: efectivo T0 → rescate de FCI.
 * Nunca se rompe una caución.
 */
export function guard(input: GuardInput): GuardianResult {
  const { plan, analysis, request, holidays } = input;
  const asOf = analysis.asOf;
  const series = liquidSeries(plan, analysis);
  const liquidToday = Math.max(0, series[0]?.liquid ?? 0);
  const fci = Math.max(0, Math.min(input.fciPosition, liquidToday));
  const cashT0 = liquidToday - fci;
  const payDate = request.date < asOf ? asOf : request.date;

  const actions: GuardianAction[] = [];
  let remaining = request.amount;

  const useCash = Math.min(cashT0, remaining);
  if (useCash > 0) {
    actions.push({ order: 1, source: "efectivo_t0", amount: useCash, availableOn: asOf, arrivesInTime: true, cost: 0 });
    remaining -= useCash;
  }

  const useFci = Math.min(fci, remaining);
  if (useFci > 0) {
    const sameDay = isBusinessDay(asOf, holidays) && input.hourBA < FCI_CUTOFF_HOUR;
    // Antes del corte en día hábil: T+0. Después del corte: próximo hábil. Fin de semana/feriado: primer hábil.
    const availableOn = sameDay ? asOf : isBusinessDay(asOf, holidays) ? nextBusinessDay(asOf, holidays) : onOrNextBusinessDay(asOf, holidays);
    actions.push({
      order: actions.length + 1, source: "fci_rescate", amount: useFci, availableOn, arrivesInTime: availableOn <= payDate,
      cost: Math.round((useFci * input.fciTna * OPPORTUNITY_DAYS) / 365),
    });
    remaining -= useFci;
  }

  // Impacto: restar el imprevisto desde su fecha y ver el peor día.
  const after = series.map((p) => ({ date: p.date, amount: p.liquid - (p.date >= payDate ? request.amount : 0) }));
  const worst = after.reduce((m, p) => (p.amount < m.amount ? p : m), after[0] ?? { date: payDate, amount: 0 });
  const inTime = actions.every((a) => a.arrivesInTime);
  const covered = remaining <= 0 && inTime && worst.amount >= 0;

  let message: string;
  if (remaining > 0) message = `No alcanza: faltan ${ars(remaining)} para el pago del ${fecha(payDate)} sin romper cauciones.`;
  else if (!inTime) message = `Alcanza, pero el rescate del FCI llega después del ${fecha(payDate)}.`;
  else if (worst.amount < 0) message = `Se cubre el imprevisto, pero el ${fecha(worst.date)} faltarían ${ars(-worst.amount)} para otros pagos.`;
  else message = `Cubierto: ${actions.map((a) => `${a.source === "efectivo_t0" ? "efectivo" : "rescate FCI"} ${ars(a.amount)}`).join(" + ")}. Las cauciones no se tocan.`;

  return {
    covered,
    shortfall: Math.max(0, remaining) + (worst.amount < 0 && remaining <= 0 ? -worst.amount : 0),
    actions,
    newMinBalance: { date: worst.date, amount: worst.amount },
    untouchedCauciones: plan.suggestions.filter((s) => s.instrument === "caucion").map((s) => s.id),
    message,
  };
}

/** Cuándo llega un rescate de FCI pedido hoy (antes del corte en día hábil: hoy; si no, el próximo hábil). */
function fciAvailableToday(asOf: IsoDate, hourBA: number, holidays: Holidays): IsoDate {
  if (!isBusinessDay(asOf, holidays)) return onOrNextBusinessDay(asOf, holidays);
  return hourBA < FCI_CUTOFF_HOUR ? asOf : nextBusinessDay(asOf, holidays);
}

export interface LateInput extends Omit<GuardInput, "request"> {
  request: LateCollectionRequest;
}

/**
 * "¿Y si me pagan tarde?": un ingreso del calendario entra `delayDays` días después.
 * Mientras no entra, el saldo líquido queda más bajo. Si el efectivo (lo líquido menos el FCI) no alcanza
 * algún día de esa ventana, se propone rescatar FCI antes de ese día. Nunca se rompe una caución.
 * Devuelve null si no hay ingresos futuros (o el id no es un ingreso).
 */
export function lateCollection(input: LateInput): LateCollectionResult | null {
  const { plan, analysis, request, holidays } = input;
  const asOf = analysis.asOf;
  const ingresos = analysis.events.filter((e) => e.type === "ingreso" && e.businessDate >= asOf);
  const ev = request.eventId ? ingresos.find((e) => e.id === request.eventId) : ingresos[0];
  if (!ev) return null;

  const delay = Math.max(1, Math.min(90, Math.round(request.delayDays)));
  const newDate = onOrNextBusinessDay(addDays(ev.businessDate, delay), holidays);
  const inWindow = (d: IsoDate) => d >= ev.businessDate && d < newDate;

  const series = liquidSeries(plan, analysis);
  const after = series.map((p) => ({ date: p.date, amount: p.liquid - (inWindow(p.date) ? ev.amount : 0) }));
  const window = after.filter((p) => inWindow(p.date));
  const worst = (window.length ? window : after).reduce((m, p) => (p.amount < m.amount ? p : m), (window.length ? window : after)[0] ?? { date: newDate, amount: 0 });
  const overallWorst = after.reduce((m, p) => (p.amount < m.amount ? p : m), after[0] ?? worst);

  // Lo líquido incluye el FCI: el efectivo de cada día es lo líquido menos la posición en el FCI.
  const fci = Math.max(0, Math.min(input.fciPosition, Math.max(0, series[0]?.liquid ?? 0)));
  const firstShort = window.find((p) => p.amount - fci < 0);
  const rescue = Math.min(fci, Math.max(0, fci - worst.amount));
  const shortfall = Math.max(0, -worst.amount);

  const actions: GuardianAction[] = [];
  if (rescue > 0 && firstShort) {
    // Se rescata lo más tarde posible (el hábil anterior al primer día corto), pero no antes de lo que se puede hoy.
    const latest = onOrPrevBusinessDay(firstShort.date, holidays);
    const earliest = fciAvailableToday(asOf, input.hourBA, holidays);
    const availableOn = latest > earliest ? latest : earliest;
    // Costo: el interés del FCI hasta que entra la cobranza y se vuelve a suscribir.
    const days = Math.max(1, diffDays(availableOn, newDate));
    actions.push({
      order: 1, source: "fci_rescate", amount: rescue, availableOn, arrivesInTime: availableOn <= firstShort.date,
      cost: Math.round((rescue * input.fciTna * days) / 365),
    });
  }
  const inTime = actions.every((a) => a.arrivesInTime);
  const covered = shortfall === 0 && inTime;

  const what = `${ev.concept} (${ars(ev.amount)})`;
  let message: string;
  if (shortfall > 0) message = `Si ${what} entra el ${fecha(newDate)} en vez del ${fecha(ev.businessDate)}, el ${fecha(worst.date)} faltarían ${ars(shortfall)} aun rescatando todo el FCI. Habría que adelantar una cobranza o postergar un pago; las cauciones no se tocan.`;
  else if (!firstShort) {
    const margin = worst.amount - fci;
    message = `Si ${what} entra el ${fecha(newDate)} en vez del ${fecha(ev.businessDate)}, aguantás: los pagos de esos días ya los cubren el efectivo y la escalera de cauciones, y el FCI (el colchón) queda intacto${margin > 0 ? `. El día más justo te sobran ${ars(margin)} de efectivo` : ""}.`;
  }
  else if (!inTime) message = `Si ${what} se atrasa hasta el ${fecha(newDate)}, el ${fecha(firstShort.date)} te falta efectivo y el rescate del FCI ya no llega a tiempo.`;
  else message = `Si ${what} se atrasa hasta el ${fecha(newDate)}, el ${fecha(firstShort.date)} te falta efectivo: rescatá ${ars(rescue)} del FCI para el ${fecha(actions[0].availableOn)} y volvé a suscribir cuando entre la cobranza. Las cauciones no se tocan.`;

  return {
    covered,
    shortfall,
    actions,
    newMinBalance: { date: overallWorst.date, amount: overallWorst.amount },
    untouchedCauciones: plan.suggestions.filter((s) => s.instrument === "caucion").map((s) => s.id),
    message,
    event: { id: ev.id, concept: ev.concept, amount: ev.amount, date: ev.businessDate },
    newDate,
    firstShortDate: firstShort?.date,
  };
}

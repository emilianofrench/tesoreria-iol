import type { Analysis, Ars, GuardianAction, GuardianRequest, GuardianResult, IsoDate, Plan } from "@/lib/contracts";
import { isBusinessDay, nextBusinessDay, onOrNextBusinessDay, type Holidays } from "./businessDays";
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

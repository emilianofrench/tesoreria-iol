/**
 * Eventos del embudo de la demo (los cuenta el servidor en usage_counters, por día).
 * Lista cerrada: el endpoint rechaza cualquier otro nombre.
 */
export const EVENTS = {
  demo_completa: "Tocó «Ver la demo completa»",
  recorrido: "Reprodujo el recorrido automático",
  plan_armado: "Llegó a un plan",
  imprevisto: "Probó un imprevisto (pago o cobranza atrasada)",
  escenario: "Comparó un escenario",
  operacion_ejecutada: "Ejecutó una operación (simulada)",
  pagos_a_mano: "Cargó o editó pagos a mano",
  calendario_ics: "Descargó los vencimientos para su calendario",
  pdf: "Descargó el plan en PDF",
  calculadora: "Usó la calculadora de caja parada",
  calculadora_plan: "Pasó de la calculadora al plan",
  empezar_de_cero: "Tocó «Empezar de cero»",
} as const;

export type EventName = keyof typeof EVENTS;

export const isEventName = (x: unknown): x is EventName => typeof x === "string" && x in EVENTS;

/** Desde el navegador: registra el evento sin esperar ni molestar si falla. */
export function trackEvent(name: EventName): void {
  if (typeof window === "undefined") return;
  void fetch("/api/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
    keepalive: true,
  }).catch(() => {});
}

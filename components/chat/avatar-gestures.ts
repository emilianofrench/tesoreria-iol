/** Gestos del tesorero: se superponen al estado (quieto, pensando, hablando) y se apagan solos. */
export type GestureKind = "wave" | "celebrate" | "serious";

/** `id` cambia en cada pedido, para poder repetir el mismo gesto. */
export interface Gesture {
  kind: GestureKind;
  id: number;
}

export const GESTURE_SECONDS: Record<GestureKind, number> = { wave: 3.8, celebrate: 4.5, serious: 7 };

const FADE = 0.45;
const smooth = (x: number) => x * x * (3 - 2 * x);

/** De 0 a 1 entre `start` y `end`, con entrada y salida suaves de `fade` segundos. */
function pulse(elapsed: number, start: number, end: number, fade: number): number {
  if (elapsed <= start || elapsed >= end) return 0;
  return smooth(Math.min(1, (elapsed - start) / fade, (end - elapsed) / fade));
}

/** Intensidad de 0 a 1: entra y sale suave. `still` (reducir movimiento) la deja en 0 o 1, sin transición. */
export function gestureStrength(kind: GestureKind, elapsed: number, still = false): number {
  const total = GESTURE_SECONDS[kind];
  if (elapsed < 0 || elapsed >= total) return 0;
  if (still) return 1;
  return pulse(elapsed, 0, total, FADE);
}

/** Saludo con la galera: la mano llega al ala (`reach`), recién ahí la levanta (`lift`), y al final la deja puesta antes de bajar. */
export function hatTip(elapsed: number, still = false): { reach: number; lift: number } {
  const total = GESTURE_SECONDS.wave;
  const on = elapsed >= 0 && elapsed < total;
  if (still || !on) return { reach: on ? 1 : 0, lift: on ? 1 : 0 };
  return { reach: pulse(elapsed, 0, total, 0.5), lift: pulse(elapsed, 0.5, total - 0.5, 0.5) };
}

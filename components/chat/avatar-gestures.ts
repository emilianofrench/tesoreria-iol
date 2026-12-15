/** Gestos del tesorero: se superponen al estado (quieto, pensando, hablando) y se apagan solos. */
export type GestureKind = "wave" | "celebrate" | "serious";

/** `id` cambia en cada pedido, para poder repetir el mismo gesto. */
export interface Gesture {
  kind: GestureKind;
  id: number;
}

export const GESTURE_SECONDS: Record<GestureKind, number> = { wave: 3.2, celebrate: 4.5, serious: 7 };

const FADE = 0.45;
const smooth = (x: number) => x * x * (3 - 2 * x);

/** Intensidad de 0 a 1: entra y sale suave. `still` (reducir movimiento) la deja en 0 o 1, sin transición. */
export function gestureStrength(kind: GestureKind, elapsed: number, still = false): number {
  const total = GESTURE_SECONDS[kind];
  if (elapsed < 0 || elapsed >= total) return 0;
  if (still) return 1;
  return smooth(Math.min(1, elapsed / FADE, (total - elapsed) / FADE));
}

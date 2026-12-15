import { describe, expect, it } from "vitest";
import { GESTURE_SECONDS, gestureStrength, hatTip } from "./avatar-gestures";

describe("gestureStrength", () => {
  it("arranca en 0, llega a 1 y vuelve a 0", () => {
    expect(gestureStrength("wave", 0)).toBe(0);
    expect(gestureStrength("wave", GESTURE_SECONDS.wave / 2)).toBe(1);
    expect(gestureStrength("wave", GESTURE_SECONDS.wave)).toBe(0);
    expect(gestureStrength("wave", 100)).toBe(0);
  });
  it("entra de a poco", () => {
    const a = gestureStrength("serious", 0.1);
    const b = gestureStrength("serious", 0.3);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(1);
  });
  it("con movimiento reducido no hay transición", () => {
    expect(gestureStrength("celebrate", 0.01, true)).toBe(1);
    expect(gestureStrength("celebrate", GESTURE_SECONDS.celebrate, true)).toBe(0);
  });
});

describe("hatTip", () => {
  it("la galera nunca se mueve sin la mano en el ala", () => {
    for (let t = 0; t <= GESTURE_SECONDS.wave; t += 0.05) {
      const { reach, lift } = hatTip(t);
      if (lift > 0) expect(reach).toBe(1);
    }
    expect(hatTip(GESTURE_SECONDS.wave / 2)).toEqual({ reach: 1, lift: 1 });
    expect(hatTip(GESTURE_SECONDS.wave)).toEqual({ reach: 0, lift: 0 });
  });
  it("con movimiento reducido aparece levantada, sin transición", () => {
    expect(hatTip(0.01, true)).toEqual({ reach: 1, lift: 1 });
    expect(hatTip(50, true)).toEqual({ reach: 0, lift: 0 });
  });
});

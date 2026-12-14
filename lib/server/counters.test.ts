import { describe, expect, it } from "vitest";
import { isEventName } from "@/lib/events";
import { incrementCounter, readCounter } from "./counters";

describe("contadores (sin Supabase: en memoria)", () => {
  it("suma y devuelve el total por clave", async () => {
    expect(await incrementCounter("rl:test:1")).toBe(1);
    expect(await incrementCounter("rl:test:1")).toBe(2);
    expect(await incrementCounter("rl:test:1", 5)).toBe(7);
    expect(await incrementCounter("rl:otra:1")).toBe(1);
    expect(await readCounter("rl:test:1")).toBe(7);
    expect(await readCounter("rl:nunca")).toBe(0);
  });
});

describe("eventos del embudo", () => {
  it("acepta solo los nombres de la lista", () => {
    expect(isEventName("demo_completa")).toBe(true);
    expect(isEventName("imprevisto")).toBe(true);
    expect(isEventName("cualquier_cosa")).toBe(false);
    expect(isEventName(42)).toBe(false);
  });
});

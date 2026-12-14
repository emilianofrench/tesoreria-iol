import { describe, expect, it } from "vitest";
import { costUsd } from "./claude-cost";

describe("costo de Claude", () => {
  it("Haiku 5.5: USD 0,10 / 0,50 por millón", () => {
    expect(costUsd("claude-haiku-5-5", { input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(0.1);
    expect(costUsd("claude-haiku-5-5", { input_tokens: 2000, output_tokens: 1000 })).toBeCloseTo(0.0007);
  });
  it("cache: escritura 1,25x y lectura 0,1x del precio de entrada", () => {
    expect(costUsd("claude-haiku-5-5", { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1_000_000, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(0.135);
  });
  it("un modelo desconocido se cuenta caro", () => {
    expect(costUsd("modelo-nuevo", { input_tokens: 1_000_000, output_tokens: 0 })).toBe(10);
  });
});

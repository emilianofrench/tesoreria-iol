import { describe, expect, it } from "vitest";
import { forSpeech } from "./speech-text";

describe("texto para la voz", () => {
  it("saca el markdown y lee los montos", () => {
    expect(forSpeech("**Liquidez:** $ 47,8 M de colchón.")).toBe("Liquidez: 47,8 millones de pesos de colchón.");
    expect(forSpeech("Faltan $ 1.234.567 (20 %).")).toBe("Faltan 1.234.567 pesos (20 por ciento).");
    expect(forSpeech("Hoy:\n\n- Uno.\n- Dos.")).toBe("Hoy: Uno. Dos.");
  });
});

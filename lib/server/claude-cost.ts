/** Costo en USD de una respuesta de Claude, a partir de su `usage` (para el tope diario de la demo). */

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/** USD por millón de tokens [entrada, salida] (precios de la API de Anthropic, prompts de hasta 100K tokens). */
const PRICES: [RegExp, number, number][] = [
  [/haiku-5-5/, 0.1, 0.5],
  [/haiku-4-5/, 1, 5],
  [/sonnet/, 3, 15],
  [/opus-5-5/, 4, 20],
];
const FALLBACK_PRICE: [number, number] = [10, 50]; // modelo desconocido: se cuenta caro, para no pasarse

export function costUsd(model: string, u: Usage): number {
  const [inP, outP] = PRICES.find(([re]) => re.test(model))?.slice(1) as [number, number] | undefined ?? FALLBACK_PRICE;
  const input = u.input_tokens + 1.25 * (u.cache_creation_input_tokens ?? 0) + 0.1 * (u.cache_read_input_tokens ?? 0);
  return (input * inP + u.output_tokens * outP) / 1_000_000;
}

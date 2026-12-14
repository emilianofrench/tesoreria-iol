/** Cartel fijo del modo simulado: deja claro que es una demo con datos ficticios. */
export function DemoBanner() {
  return (
    <div role="note" className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900">
      <strong className="font-semibold">Demo simulada</strong>
      <span className="mx-1.5 text-amber-400">·</span>
      Los datos y las operaciones son ficticios, no se toca ninguna cuenta real
      <span className="mx-1.5 text-amber-400">·</span>
      No es asesoramiento financiero
    </div>
  );
}

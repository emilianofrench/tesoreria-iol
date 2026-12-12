"use client";

import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

/** Botones para probar los toasts y el manejo de errores del api-client. */
export function ToastDemo() {
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="secondary" onClick={() => toast.success("Caución a 7 días por $ 150.000 ejecutada.", "Listo")}>
        Toast de éxito
      </Button>
      <Button variant="secondary" onClick={() => toast.info("Las tasas son de referencia: el mercado está cerrado.")}>
        Toast informativo
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          // Con la API real y sin back, cae en el manejo de error del cliente (toast automático).
          api.prepareOperation("op-inexistente").catch(() => {});
        }}
      >
        Error del api-client
      </Button>
    </div>
  );
}

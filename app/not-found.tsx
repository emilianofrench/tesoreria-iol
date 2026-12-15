"use client";

import { Card, LinkButton } from "@/components/ui";
import { tr } from "@/lib/i18n";

export default function NotFound() {
  return (
    <Card padding="lg" className="mx-auto mt-8 max-w-lg text-center">
      <p className="text-sm font-medium text-brand">404</p>
      <h1 className="mt-1 text-xl font-semibold">{tr("Este módulo todavía no está disponible")}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {tr("La página no existe o se está construyendo. Elegí otro módulo de la barra lateral.")}
      </p>
      <LinkButton href="/" variant="secondary" className="mt-5">
        {tr("Volver al inicio")}
      </LinkButton>
    </Card>
  );
}

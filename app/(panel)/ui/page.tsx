import type { Metadata } from "next";
import { IolStatusPillView } from "@/components/layout/IolStatusPill";
import { PageHeader } from "@/components/layout/PageHeader";
import { ToastDemo } from "./ToastDemo";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Kpi,
  LinkButton,
  MoneyText,
  RateText,
  SkeletonText,
  Stepper,
} from "@/components/ui";

export const metadata: Metadata = { title: "Design system · Tesorero IOL" };

/** Catálogo de componentes (F-1). Sirve de referencia para maquetar las páginas. */
export default function DesignSystemPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Design system"
        subtitle="Componentes base en components/ui (importar desde @/components/ui). El Stepper queda para pasos internos, como el wizard de onboarding."
        actions={<LinkButton href="/" variant="secondary">Volver</LinkButton>}
      />

      <Card>
        <CardHeader title="Paleta" subtitle="Tokens de Tailwind definidos en app/globals.css" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["brand", "#6A2BB8", "bg-brand"],
            ["brand-deep", "#3B1A6B", "bg-brand-deep"],
            ["lavender", "#EDE5F9", "bg-lavender"],
            ["canvas", "#F4F2F7", "bg-canvas"],
            ["ink", "#1C1426", "bg-ink"],
          ].map(([name, hex, cls]) => (
            <div key={name} className="overflow-hidden rounded-xl border border-line">
              <div className={`h-16 ${cls}`} />
              <div className="p-2 text-xs">
                <p className="font-semibold">{name}</p>
                <p className="text-ink-muted">{hex}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Button" />
          <div className="flex flex-wrap items-center gap-3">
            <Button>Preparar</Button>
            <Button variant="secondary">Verificar estado</Button>
            <Button variant="ghost">Cancelar</Button>
            <Button variant="danger">Rechazar</Button>
            <Button loading>Validando…</Button>
            <Button disabled>Deshabilitado</Button>
            <Button size="sm">Chico</Button>
            <Button size="lg">Enviar a IOL</Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Badge" />
          <div className="flex flex-wrap gap-2">
            <Badge>mensual</Badge>
            <Badge tone="brand">caución</Badge>
            <Badge tone="success" dot>executed</Badge>
            <Badge tone="warning" dot>awaiting_confirmation</Badge>
            <Badge tone="danger" dot>rejected</Badge>
            <Badge tone="info">quincenal</Badge>
          </div>
        </Card>

        <Card>
          <CardHeader title="MoneyText" subtitle="Formato $ 1.234.567" />
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-ink-muted">Normal</dt>
            <dd><MoneyText amount={120000000} /></dd>
            <dt className="text-ink-muted">Compacto</dt>
            <dd><MoneyText amount={23500000} compact /></dd>
            <dt className="text-ink-muted">Con signo (ingreso)</dt>
            <dd><MoneyText amount={8000000} signed /></dd>
            <dt className="text-ink-muted">Con signo (egreso)</dt>
            <dd><MoneyText amount={-9500000} signed /></dd>
          </dl>
        </Card>

        <Card>
          <CardHeader title="RateText" subtitle="TNA con badge cuando no viene de IOL" />
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-ink-muted">De IOL</dt>
            <dd><RateText tna={0.325} source="iol" /></dd>
            <dt className="text-ink-muted">Mercado cerrado</dt>
            <dd><RateText tna={null} fallbackTna={0.3} /></dd>
            <dt className="text-ink-muted">Fallback</dt>
            <dd><RateText tna={0.3} source="fallback" /></dd>
            <dt className="text-ink-muted">Estimada (FCI)</dt>
            <dd><RateText tna={0.28} source="estimada" /></dd>
          </dl>
        </Card>
      </div>

      <Card>
        <CardHeader title="Kpi" />
        <div className="grid gap-6 sm:grid-cols-4">
          <Kpi size="hero" label="Días de gastos cubiertos" value="47" hint="Colchón objetivo: 45 días" tone="success" />
          <Kpi label="Saldo inicial" value={<MoneyText amount={120003500} compact />} hint="IOL T0 + caja declarada" />
          <Kpi label="Egresos a 90 días" value={<MoneyText amount={-61500000} compact />} tone="danger" />
          <Kpi label="Peor día" value="18/12" hint={<MoneyText amount={4200000} />} tone="warning" />
        </div>
      </Card>

      <Card>
        <CardHeader title="Stepper" subtitle="Para wizards (ej. los 3 pasos del onboarding)" />
        <Stepper
          steps={[
            { href: "/onboarding", label: "Empresa y política", state: "done" },
            { href: "/datos", label: "Datos", state: "current" },
            { href: "/analisis", label: "Análisis", state: "upcoming" },
            { href: "/plan", label: "Plan", state: "disabled" },
          ]}
        />
      </Card>

      <Card>
        <CardHeader title="Alert" />
        <div className="flex flex-col gap-3">
          <Alert tone="info" title="Tasa de referencia">
            El mercado está cerrado: las cauciones usan una TNA de referencia del 30 %.
          </Alert>
          <Alert tone="warning" title="La cuenta está en modo Automático">
            Recomendamos pasar la cuenta a <strong>Confirmar operaciones</strong>.
          </Alert>
          <Alert tone="danger" title="Te falta plata el 18/12" action={<Button size="sm" variant="secondary">Ver guardián</Button>}>
            Faltan <MoneyText amount={2300000} /> para el aguinaldo.
          </Alert>
          <Alert tone="success" title="Operación ejecutada">Caución a 7 días por $ 150.000.</Alert>
        </div>
      </Card>

      <Card>
        <CardHeader title="Toast" subtitle="lib/toast.ts · el api-client muestra los errores automáticamente (salvo { silent: true })" />
        <ToastDemo />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Skeleton" subtitle="Mientras carga la explicación de Claude" />
          <SkeletonText lines={4} />
        </Card>
        <Card tone="deep">
          <CardHeader title="IolStatusPill" subtitle={<span className="text-white/70">Estados posibles</span>} />
          <div className="flex flex-col items-start gap-2">
            <IolStatusPillView state={{ kind: "loading" }} />
            <IolStatusPillView
              state={{
                kind: "ok",
                status: {
                  connected: true,
                  mock: false,
                  accessMode: "confirm",
                  balance: { t0: 3500, t1: 3500, t2: 3500, t3: 3500, availableForWithdrawal: 3500 },
                },
              }}
            />
            <IolStatusPillView state={{ kind: "ok", status: { connected: true, mock: false, accessMode: "automatic" } }} />
            <IolStatusPillView state={{ kind: "ok", status: { connected: true, mock: true, accessMode: "confirm" } }} />
            <IolStatusPillView state={{ kind: "error", message: "Token vencido: repetir el flujo OAuth" }} />
          </div>
        </Card>
      </div>
    </div>
  );
}

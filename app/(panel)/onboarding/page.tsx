"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { FlowSteps } from "@/components/app/FlowSteps";
import { PageLoading } from "@/components/app/MissingData";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, buttonClasses, Card, CardHeader, Disclaimer, Stepper, type Step } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { CompanyProfile, Instrument, IolStatus, MarketSnapshot, TreasuryPolicy } from "@/lib/contracts";
import { formatArs, formatTna } from "@/lib/format";
import { toast } from "@/lib/toast";
import { tr, tx } from "@/lib/i18n";

const INSTRUMENTS: { id: Instrument; label: string; hint: string }[] = [
  { id: "caucion", label: "Caución", hint: "Préstamo garantizado a plazo fijo corto (1 a 120 días)" },
  { id: "fci_mm", label: "FCI money market", hint: "Rescate inmediato, para el colchón" },
  { id: "fci_rf", label: "FCI renta fija", hint: "Algo más de rendimiento, rescate en 24-48 h" },
  { id: "bono", label: "Bonos y letras (LECAP)", hint: "Solo se simulan; se compran desde IOL" },
];

const MODE_LABEL: Record<IolStatus["accessMode"], string> = {
  automatic: "Automático",
  confirm: "Confirmar operaciones",
  read_only: "Solo lectura",
  unknown: "Desconocido",
};

const WIZARD = ["Empresa", "Conexión IOL", "Política"];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [policy, setPolicy] = useState<TreasuryPolicy | null>(null);
  const [status, setStatus] = useState<IolStatus | null>(null);
  const [market, setMarket] = useState<MarketSnapshot | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const [existing, defaults] = await Promise.all([
        api.getOnboarding({ silent: true }).catch(() => null),
        api.getOnboardingDefaults(),
      ]);
      setCompany(existing?.company ?? { name: "", sector: "", declaredCash: 0 });
      setPolicy(existing?.policy ?? defaults);
    })();
    api.getIolStatus({ silent: true }).then(setStatus).catch(() => setStatus(null));
    api.getMarket({ silent: true }).then(setMarket).catch(() => setMarket(null));
  }, []);

  if (!company || !policy) return <PageLoading />;

  const wizardSteps: Step[] = WIZARD.map((label, i) => ({
    href: `#paso-${i + 1}`,
    label,
    state: i < step ? "done" : i === step ? "current" : "upcoming",
  }));

  const companyValid = company.name.trim().length > 0 && company.declaredCash >= 0;

  function setInstrument(id: Instrument, on: boolean) {
    setPolicy((p) =>
      p && { ...p, allowedInstruments: on ? [...new Set([...p.allowedInstruments, id])] : p.allowedInstruments.filter((x) => x !== id) },
    );
  }

  async function save() {
    if (!company || !policy) return;
    setSaving(true);
    try {
      const res = await api.saveOnboarding({ company, policy });
      for (const w of res.warnings ?? []) toast.info(w);
      toast.success("Guardamos la empresa y la política.");
      router.push("/datos");
    } catch {
      // el toast lo muestra api-client
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={0} />
      <PageHeader title={tr("Empresa y política")} subtitle={tr("Tres pasos para que TesorerIA conozca a tu empresa y sus reglas.")} />

      <div className="pointer-events-none">
        <Stepper steps={wizardSteps} />
      </div>

      {step === 0 && (
        <Card>
          <CardHeader title={tr("1 · Empresa")} subtitle={tr("La caja fuera de IOL se suma al saldo de la cuenta para proyectar.")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("Razón social")}>
              <input
                className={inputCls}
                value={company.name}
                placeholder="Distribuidora del Sur SRL"
                onChange={(e) => setCompany({ ...company, name: e.target.value })}
              />
            </Field>
            <Field label={tr("Rubro")}>
              <input
                className={inputCls}
                value={company.sector ?? ""}
                placeholder={tr("Distribución mayorista")}
                onChange={(e) => setCompany({ ...company, sector: e.target.value })}
              />
            </Field>
            <Field label={tr("Caja fuera de IOL (banco)")} hint={formatArs(company.declaredCash)}>
              <input
                className={inputCls}
                type="number"
                min={0}
                step={1000000}
                value={company.declaredCash}
                onChange={(e) => setCompany({ ...company, declaredCash: Math.max(0, Math.round(Number(e.target.value))) })}
              />
            </Field>
          </div>
          <div className="mt-5 flex flex-wrap justify-between gap-2">
            <Button
              variant="ghost"
              onClick={() => setCompany({ name: "Distribuidora del Sur SRL", sector: "Distribución mayorista", declaredCash: 120_000_000 })}
            >
              {tr("Completar con la empresa de ejemplo")}
            </Button>
            <Button disabled={!companyValid} onClick={() => setStep(1)}>
              {tr("Siguiente")}
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <CardHeader title={tr("2 · Conexión con IOL")} subtitle={tr("Leemos saldo y tasas desde el MCP de IOL. Nunca operamos sin tu clic.")} />
          {!status ? (
            <Alert tone="warning">{tr("No pudimos consultar el estado de IOL. Podés seguir y reintentar más tarde.")}</Alert>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Info label={tr("Estado")}>
                  <Badge tone={status.connected ? "success" : "danger"} dot>
                    {tr(status.connected ? (status.mock ? "Conectado (simulado)" : "Conectado") : "Desconectado")}
                  </Badge>
                </Info>
                <Info label={tr("Modo de la cuenta")}>
                  <Badge tone={status.accessMode === "confirm" ? "brand" : "warning"}>{tr(MODE_LABEL[status.accessMode])}</Badge>
                </Info>
                <Info label={tr("Saldo T0 en IOL")}>
                  <span className="tabular font-semibold">{tr(status.balance ? formatArs(status.balance.t0) : "—")}</span>
                </Info>
              </div>
              {status.accessMode !== "confirm" && (
                <Alert tone="warning" title={tr("Recomendamos pasar la cuenta a “Confirmar operaciones”")}>
                  {tr("Así cada caución o suscripción se ejecuta solo desde un link de IOL de un solo uso. Pedíselo al asistente de IOL.")}
                </Alert>
              )}
              {status.accessMode === "confirm" && (
                <Alert tone="success">{tr("Modo “Confirmar operaciones”: cada operación se confirma en IOL con un link de un solo uso.")}</Alert>
              )}
              {status.mock && (
                <Alert tone="info">{tr("Demo simulada: el saldo y las operaciones son ficticios, no se toca la cuenta real.")}</Alert>
              )}
              {!status.mock && !status.connected && (
                <Alert
                  tone="warning"
                  title={tr("Conectá tu cuenta de IOL")}
                  action={
                    <a href={api.iolConnectUrl("/onboarding")} className={buttonClasses("primary", "sm")}>
                      {tr("Conectar con IOL")}
                    </a>
                  }
                >
                  {tr("Te llevamos al login oficial de IOL. La app nunca ve tu contraseña.")}
                </Alert>
              )}
              {status.connected && status.auth === "oauth" && (
                <p className="text-xs text-ink-muted">{tr("Conectado con tu login de IOL (OAuth).")}</p>
              )}
              {status.error && status.connected && <Alert tone="danger">{tr(status.error.message)}</Alert>}
            </div>
          )}
          <div className="mt-5 flex justify-between gap-2">
            <Button variant="secondary" onClick={() => setStep(0)}>
              {tr("Atrás")}
            </Button>
            <Button onClick={() => setStep(2)}>{tr("Siguiente")}</Button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader title={tr("3 · Política de tesorería")} subtitle={tr("Las reglas que el motor respeta siempre. TesorerIA propone; vos aprobás.")} />
          <div className="flex flex-col gap-6">
            <Field label={tx`Colchón mínimo: ${policy.cushionDays} días de gasto`} hint={tr("Plata disponible en el día (efectivo o FCI money market).")}>
              <input
                type="range"
                min={0}
                max={180}
                step={5}
                value={policy.cushionDays}
                onChange={(e) => setPolicy({ ...policy, cushionDays: Number(e.target.value) })}
                className="w-full accent-brand"
              />
              <div className="flex justify-between text-xs text-ink-muted">
                <span>0</span>
                <span>{tr("45 (1,5 meses)")}</span>
                <span>180</span>
              </div>
            </Field>

            <div>
              <p className="mb-2 text-sm font-medium">{tr("Instrumentos permitidos")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex cursor-not-allowed items-start gap-3 rounded-xl border border-line bg-canvas p-3 opacity-80">
                  <input type="checkbox" checked disabled className="mt-1 accent-brand" />
                  <span>
                    <span className="block text-sm font-medium">{tr("Efectivo")}</span>
                    <span className="block text-xs text-ink-muted">{tr("Siempre permitido")}</span>
                  </span>
                </label>
                {INSTRUMENTS.map((ins) => {
                  const on = policy.allowedInstruments.includes(ins.id);
                  return (
                    <label
                      key={ins.id}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                        on ? "border-brand/40 bg-lavender" : "border-line bg-surface hover:bg-canvas",
                      )}
                    >
                      <input type="checkbox" checked={on} onChange={(e) => setInstrument(ins.id, e.target.checked)} className="mt-1 accent-brand" />
                      <span>
                        <span className="block text-sm font-medium">{tr(ins.label)}</span>
                        <span className="block text-xs text-ink-muted">{tr(ins.hint)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Plazo máximo de caución (días)")} hint={tr("Entre 1 y 120.")}>
                <input
                  className={inputCls}
                  type="number"
                  min={1}
                  max={120}
                  value={policy.maxCaucionDays}
                  onChange={(e) => setPolicy({ ...policy, maxCaucionDays: clamp(Number(e.target.value), 1, 120) })}
                />
              </Field>
              <Field label={tr("Tope por operación")} hint={tx`${formatArs(policy.maxPerOperation)} · el servidor aplica además su tope duro.`}>
                <input
                  className={inputCls}
                  type="number"
                  min={1}
                  step={10000}
                  value={policy.maxPerOperation}
                  onChange={(e) => setPolicy({ ...policy, maxPerOperation: Math.max(1, Math.round(Number(e.target.value))) })}
                />
              </Field>
              <Field label={tr("FCI money market para el colchón")}>
                <select
                  className={inputCls}
                  value={policy.fciMoneyMarketAsset ?? ""}
                  onChange={(e) => setPolicy({ ...policy, fciMoneyMarketAsset: e.target.value || undefined })}
                >
                  {!market && policy.fciMoneyMarketAsset && <option value={policy.fciMoneyMarketAsset}>{tr(policy.fciMoneyMarketAsset)}</option>}
                  {market?.fci
                    .filter((f) => f.currency === "ARS")
                    .map((f) => (
                      <option key={f.asset} value={f.asset} disabled={!f.operable}>
                        {tr(f.description)} ({tr(f.asset)})
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={tx`TNA estimada del FCI: ${formatTna(policy.fciEstimatedTna)}`} hint={tr("Solo para proyectar; no es una tasa garantizada.")}>
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  max={200}
                  step={0.5}
                  value={Math.round(policy.fciEstimatedTna * 1000) / 10}
                  onChange={(e) => setPolicy({ ...policy, fciEstimatedTna: Math.max(0, Number(e.target.value)) / 100 })}
                />
              </Field>
            </div>

            {market && (
              <div className="rounded-xl bg-canvas p-3 text-xs text-ink-muted">
                {tr("Tasas de caución de referencia hoy:")}{" "}
                {tr(market.caucion.map((c) => `${c.days} d ${c.tna === null ? "—" : formatTna(c.tna)}`).join(" · "))}
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep(1)}>
              {tr("Atrás")}
            </Button>
            <div className="flex items-center gap-3">
              <Disclaimer kind="advice" />
              <Button loading={saving} onClick={save}>
                {tr("Guardar y cargar datos")}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

const inputCls =
  "h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(n || min)));
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{tr(label)}</span>
      {children}
      {hint && <span className="text-xs text-ink-muted">{tr(hint)}</span>}
    </label>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-muted">{tr(label)}</p>
      {children}
    </div>
  );
}

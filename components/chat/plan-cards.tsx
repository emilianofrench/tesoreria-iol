"use client";

import { useEffect, useState } from "react";
import { Button, Disclaimer } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { Instrument, Onboarding, PlanComparison, PlanOption, PlanProfile, Sector, TreasuryPolicy } from "@/lib/contracts";
import { formatArs, formatArsCompact, formatTna } from "@/lib/format";
import { ChatCard } from "./cards";

// ─────────── Preferencias: qué instrumentos y qué sectores ───────────

type Tone = "low" | "mid" | "high";
interface InstrumentInfo {
  id: Instrument;
  name: string;
  what: string;
  more: string;
  risk: [Tone, string];
  liquidity: string;
  note?: string;
}

const FIXED: InstrumentInfo[] = [
  {
    id: "efectivo",
    name: "Efectivo",
    what: "Plata disponible en la cuenta para los pagos de los próximos días.",
    more: "No rinde nada, pero está siempre disponible.",
    risk: ["low", "Sin riesgo"],
    liquidity: "Inmediata",
  },
  {
    id: "caucion",
    name: "Caución",
    what: "Le prestás plata a otro inversor por 1 a 30 días, con garantía y a tasa fija.",
    more: "La garantiza el mercado (BYMA) con los títulos del que toma la plata. Sabés de entrada cuánto vas a cobrar y cuándo vuelve. IOL pide un mínimo de $100.000 por caución.",
    risk: ["low", "Riesgo bajo"],
    liquidity: "Al vencimiento",
  },
];

const OPTIONAL: InstrumentInfo[] = [
  {
    id: "fci_mm",
    name: "FCI money market",
    what: "Fondo que invierte en cuentas remuneradas y cauciones. Se rescata en el día.",
    more: "Es la opción para el colchón: rinde algo menos que la caución, pero la plata está disponible el mismo día. La cuotaparte casi nunca baja.",
    risk: ["low", "Riesgo bajo"],
    liquidity: "Inmediata",
  },
  {
    id: "fci_rf",
    name: "FCI renta fija",
    what: "Fondo de bonos y letras en pesos. Algunos días la cuotaparte puede bajar.",
    more: "Suele rendir más que el money market a cambio de algo de volatilidad: hay días en que el valor baja. El rescate puede tardar 1 día hábil o más. Solo se usa para la plata que sobra.",
    risk: ["mid", "Riesgo medio"],
    liquidity: "1–2 días hábiles",
  },
  {
    id: "bono",
    name: "Letras y bonos (LECAP)",
    what: "Le prestás al Tesoro a tasa fija hasta una fecha de vencimiento.",
    more: "Si la letra vence antes del pago, sabés cuánto vas a cobrar. Si hubiera que venderla antes, el precio puede variar. La app las simula con IOL, pero se compran desde IOL.",
    risk: ["mid", "Riesgo medio"],
    liquidity: "Al vencimiento",
    note: "Solo simulación",
  },
  {
    id: "acciones",
    name: "Acciones y CEDEARs",
    what: "Comprás una parte de una empresa (argentina o del exterior, con CEDEARs).",
    more: "Pueden subir o bajar mucho, incluso en pocos días: no son para la plata de los pagos. La app no las compra; te muestra ideas para mirar en IOL, por sector.",
    risk: ["high", "Riesgo alto"],
    liquidity: "En el día (precio variable)",
    note: "Solo ideas",
  },
];

const SECTORS: { id: Sector; label: string }[] = [
  { id: "energia", label: "Energía" },
  { id: "bancos", label: "Bancos" },
  { id: "utilities", label: "Servicios públicos" },
  { id: "materiales", label: "Agro y materiales" },
  { id: "tecnologia", label: "Tecnología (CEDEARs)" },
  { id: "consumo", label: "Consumo" },
];

const TONE: Record<Tone, string> = {
  low: "bg-emerald-50 text-emerald-700 border-emerald-200",
  mid: "bg-amber-50 text-amber-700 border-amber-200",
  high: "bg-red-50 text-red-700 border-red-200",
};

function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", className ?? "border-line bg-white text-ink-muted")}>{children}</span>;
}

function InstrumentTile({
  info,
  on,
  fixed,
  onToggle,
  children,
}: {
  info: InstrumentInfo;
  on: boolean;
  fixed?: boolean;
  onToggle?: () => void;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("rounded-xl border p-3 transition", on ? "border-brand/50 bg-lavender/60" : "border-line bg-white")}>
      <label className={cn("flex items-start gap-2", fixed ? "cursor-default" : "cursor-pointer")}>
        <input type="checkbox" checked={on} disabled={fixed} onChange={onToggle} className="mt-0.5 accent-brand" />
        <span className="flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-ink">{info.name}</span>
            {info.note && <Pill className="border-brand/30 bg-white text-brand">{info.note}</Pill>}
          </span>
          <span className="mt-0.5 block text-xs text-ink-muted">{info.what}</span>
        </span>
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
        <Pill className={TONE[info.risk[0]]}>{info.risk[1]}</Pill>
        <Pill>Liquidez: {info.liquidity}</Pill>
        <button type="button" onClick={() => setOpen(!open)} className="ml-auto text-xs font-medium text-brand hover:underline">
          {open ? "Cerrar" : "¿Qué significa?"}
        </button>
      </div>
      {open && <p className="mt-2 pl-6 text-xs leading-relaxed text-ink">{info.more}</p>}
      {children}
    </div>
  );
}

export function PreferencesCard({ onDone }: { onDone: (policy: TreasuryPolicy) => void }) {
  const [ob, setOb] = useState<Onboarding | null>(null);
  const [sel, setSel] = useState<Instrument[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.getOnboarding({ silent: true }).then((o) => {
      setOb(o);
      if (o) {
        setSel(o.policy.allowedInstruments.filter((i) => OPTIONAL.some((x) => x.id === i)));
        setSectors(o.policy.sectors ?? []);
      }
    }).catch(() => undefined);
  }, []);

  if (!ob) return <ChatCard><p className="text-sm text-ink-muted">Cargando…</p></ChatCard>;

  const toggle = (id: Instrument) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const toggleSector = (id: Sector) => setSectors(sectors.includes(id) ? sectors.filter((x) => x !== id) : [...sectors, id]);

  async function submit() {
    if (!ob) return;
    setSaving(true);
    try {
      const policy: TreasuryPolicy = {
        ...ob.policy,
        allowedInstruments: ["efectivo", "caucion", ...sel],
        sectors: sel.includes("acciones") ? sectors : [],
      };
      const res = await api.saveOnboarding({ company: ob.company, policy });
      setDone(true);
      onDone(res.policy);
    } catch {
      /* toast */
    } finally {
      setSaving(false);
    }
  }

  return (
    <ChatCard title="¿Dónde querés poner la plata que sobra?">
      <div className={cn("flex flex-col gap-3", done && "pointer-events-none opacity-60")}>
        <p className="text-sm text-ink-muted">
          Elegí con qué instrumentos te sentís cómodo. <strong className="text-ink">Tus pagos siempre quedan cubiertos</strong>: esto solo decide qué
          hacer con lo que sobra.
        </p>
        <div className="rounded-xl border border-dashed border-line bg-canvas p-2">
          <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Siempre incluido: cubre tus pagos</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {FIXED.map((i) => <InstrumentTile key={i.id} info={i} on fixed />)}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {OPTIONAL.map((i) => (
            <InstrumentTile key={i.id} info={i} on={sel.includes(i.id)} onToggle={() => toggle(i.id)}>
              {i.id === "acciones" && sel.includes("acciones") && (
                <div className="mt-3 border-t border-brand/20 pl-6 pt-2">
                  <p className="mb-1.5 text-xs font-medium text-ink">¿Qué sectores preferís?</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SECTORS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleSector(s.id)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-xs",
                          sectors.includes(s.id) ? "border-brand bg-brand text-white" : "border-line bg-white text-ink-muted hover:border-brand/40",
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  {sectors.length === 0 && <p className="mt-1.5 text-[11px] text-ink-muted">Sin preferencia: te mostramos ideas de varios sectores.</p>}
                </div>
              )}
            </InstrumentTile>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          <Disclaimer kind="advice" />
          <Button onClick={submit} loading={saving}>Ver opciones</Button>
        </div>
      </div>
    </ChatCard>
  );
}

// ─────────── Comparación: 2 planes vs plazo fijo ───────────

const LINE_COLOR: Record<string, string> = {
  efectivo: "bg-slate-300",
  caucion: "bg-brand",
  fci_mm: "bg-violet-300",
  fci_rf: "bg-amber-400",
  bono: "bg-sky-500",
  acciones: "bg-red-400",
};

function MixBar({ o, principal }: { o: PlanOption; principal: number }) {
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-canvas">
        {o.lines.map((l) => (
          <div key={l.label} className={LINE_COLOR[l.instrument]} style={{ width: `${(l.amount / principal) * 100}%` }} title={l.label} />
        ))}
      </div>
      <ul className="mt-2 space-y-0.5 text-xs">
        {o.lines.map((l) => (
          <li key={l.label} className="flex items-center gap-1.5">
            <span className={cn("size-2 shrink-0 rounded-full", LINE_COLOR[l.instrument])} />
            <span className="flex-1 truncate text-ink">{l.label}</span>
            <span className="tabular-nums text-ink-muted">{formatArsCompact(l.amount)}</span>
            <span className="w-14 text-right tabular-nums text-ink-muted">{l.tna !== null ? formatTna(l.tna) : "—"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompareCard({ c, onChoose }: { c: PlanComparison; onChoose: (profile: PlanProfile) => void }) {
  const [chosen, setChosen] = useState<PlanProfile | null>(null);
  const pf = c.benchmarks.find((b) => b.id === "plazo_fijo");
  const at12 = (p: { projection: PlanComparison["options"][number]["projection"] }) => p.projection.find((x) => x.months === 12)!;

  return (
    <ChatCard title="Dos formas de usar tu plata. Vos elegís.">
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        <span>✓ En los dos planes tus pagos quedan cubiertos.</span>
        <span>Caja que se reparte: <strong>{formatArs(c.principal)}</strong></span>
      </div>
      <div className={cn("grid gap-3", c.options.length > 1 && "sm:grid-cols-2")}>
        {c.options.map((o) => {
          const p12 = at12(o);
          const vsPf = pf ? p12.base - at12(pf).base : null;
          return (
            <div key={o.profile} className={cn("flex flex-col gap-3 rounded-xl border p-3", o.selected ? "border-brand/60" : "border-line")}>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-ink">{o.label}</h4>
                <Pill className={o.risk === "bajo" ? TONE.low : TONE.mid}>Riesgo {o.risk}</Pill>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-ink-muted">Ganancia estimada a 12 meses</p>
                <p className="text-xl font-bold tabular-nums text-brand-deep">
                  {formatArsCompact(p12.pessimistic)} – {formatArsCompact(p12.optimistic)}
                </p>
                <p className="text-xs text-ink-muted">
                  Escenario base {formatArsCompact(p12.base)} · {formatTna(o.tna)} TNA promedio
                </p>
                {vsPf !== null && (
                  <Pill className={cn("mt-1.5 inline-block", vsPf >= 0 ? TONE.low : TONE.high)}>
                    {vsPf >= 0 ? "+" : "−"}{formatArsCompact(Math.abs(vsPf))} vs. plazo fijo
                  </Pill>
                )}
              </div>
              <MixBar o={o} principal={c.principal} />
              <div className="space-y-1 text-xs text-ink-muted">
                <p>{o.summary}</p>
                <p><strong className="text-ink">Riesgo:</strong> {o.riskText}</p>
                <p><strong className="text-ink">Liquidez:</strong> {o.liquidity}</p>
                {o.extras.map((x) => <p key={x}>{x}</p>)}
              </div>
              <Button
                variant={o.selected ? "secondary" : "primary"}
                size="sm"
                disabled={chosen !== null}
                onClick={() => {
                  setChosen(o.profile);
                  onChoose(o.profile);
                }}
                className="mt-auto"
              >
                {chosen === o.profile ? "Elegido" : o.selected ? "Seguir con este plan" : "Usar este plan"}
              </Button>
            </div>
          );
        })}
      </div>

      <div className="mt-3 divide-y divide-line rounded-xl border border-line bg-canvas text-xs">
        {c.benchmarks.map((b) => (
          <div key={b.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2">
            <span className="font-semibold text-ink">{b.label}</span>
            <span className="tabular-nums text-ink">{formatArsCompact(at12(b).base)} en 12 meses</span>
            <span className="text-ink-muted">{b.tna > 0 ? `${formatTna(b.tna)} TNA` : ""}</span>
            <span className="basis-full text-ink-muted">{b.detail}{b.source !== "—" ? ` Fuente: ${b.source}.` : ""}</span>
          </div>
        ))}
      </div>

      {c.stockIdeas.length > 0 && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50/40 p-3">
          <p className="text-xs font-semibold text-ink">Acciones y CEDEARs: ideas para mirar en IOL</p>
          <p className="mb-2 text-[11px] text-ink-muted">La app no compra acciones y no entran en ningún plan. Variación del precio en los últimos 90 días según IOL.</p>
          <div className="grid gap-1 sm:grid-cols-2">
            {c.stockIdeas.map((s) => (
              <div key={s.symbol} className="flex items-center gap-2 text-xs">
                <span className="w-14 font-mono font-semibold text-ink">{s.symbol}</span>
                <span className="flex-1 truncate text-ink-muted">{s.name}</span>
                <span className={cn("tabular-nums", s.return90d === null ? "text-ink-muted" : s.return90d >= 0 ? "text-emerald-700" : "text-red-700")}>
                  {s.return90d === null ? "s/d" : `${s.return90d >= 0 ? "+" : ""}${(s.return90d * 100).toFixed(1).replace(".", ",")} %`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ul className="mt-3 space-y-0.5 text-[11px] text-ink-muted">
        {c.notes.map((n) => <li key={n}>{n}</li>)}
        <li>Rendimientos pasados no aseguran rendimientos futuros. El escenario pesimista del plan con renta fija resta además su volatilidad.</li>
      </ul>
      <Disclaimer kind="both" className="mt-2" />
    </ChatCard>
  );
}

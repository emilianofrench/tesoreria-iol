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
    name: "Bonos, letras y ON",
    what: "Le prestás al Tesoro (LECAP) o a empresas (obligaciones negociables) hasta una fecha.",
    more: "Si el bono vence antes del pago, sabés cuánto vas a cobrar. Si hubiera que venderlo antes, el precio puede variar. Las ON son deuda de empresas: suelen pagar más que el Tesoro, con el riesgo de esa empresa, y muchas están en dólares. Las tasas salen de las curvas de IOL.",
    risk: ["mid", "Riesgo medio"],
    liquidity: "Al vencimiento",
    note: "Solo simulación",
  },
  {
    id: "acciones",
    name: "Acciones y CEDEARs",
    what: "Comprás una parte de una empresa (argentina o del exterior, con CEDEARs).",
    more: "Pueden subir o bajar mucho, incluso en pocos días: por eso solo usan la plata que sobra y solo en planes de un año o más. Como referencia se toma el promedio histórico del S&P 500 (10 % anual). Las compras se confirman en IOL con un link, como el resto.",
    risk: ["high", "Riesgo alto"],
    liquidity: "En el día (precio variable)",
    note: "Plan de 1 año o más",
  },
];

const HORIZONS: { m: 3 | 6 | 12 | 24; label: string }[] = [
  { m: 3, label: "3 meses" },
  { m: 6, label: "6 meses" },
  { m: 12, label: "1 año" },
  { m: 24, label: "Más de 1 año" },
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
  disabled,
  disabledText,
  children,
}: {
  info: InstrumentInfo;
  on: boolean;
  fixed?: boolean;
  onToggle?: () => void;
  disabled?: boolean;
  disabledText?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("rounded-xl border p-3 transition", on ? "border-brand/50 bg-lavender/60" : "border-line bg-white", disabled && "opacity-50")}>
      <label className={cn("flex items-start gap-2", fixed || disabled ? "cursor-default" : "cursor-pointer")}>
        <input type="checkbox" checked={on} disabled={fixed || disabled} onChange={onToggle} className="mt-0.5 accent-brand" />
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
      {disabled && disabledText && <p className="mt-2 pl-6 text-[11px] font-medium text-ink-muted">{disabledText}</p>}
      {children}
    </div>
  );
}

export function PreferencesCard({ onDone }: { onDone: (policy: TreasuryPolicy) => void }) {
  const [ob, setOb] = useState<Onboarding | null>(null);
  const [sel, setSel] = useState<Instrument[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [horizon, setHorizon] = useState<3 | 6 | 12 | 24>(12);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.getOnboarding({ silent: true }).then((o) => {
      setOb(o);
      if (o) {
        setSel(o.policy.allowedInstruments.filter((i) => OPTIONAL.some((x) => x.id === i)));
        setSectors(o.policy.sectors ?? []);
        setHorizon(o.policy.horizonMonths ?? 12);
      }
    }).catch(() => undefined);
  }, []);

  if (!ob) return <ChatCard><p className="text-sm text-ink-muted">Cargando…</p></ChatCard>;

  const stocksOk = horizon >= 12;
  const toggle = (id: Instrument) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const pickHorizon = (h: 3 | 6 | 12 | 24) => {
    setHorizon(h);
    if (h < 12) setSel((cur) => cur.filter((x) => x !== "acciones"));
  };
  const toggleSector = (id: Sector) => setSectors(sectors.includes(id) ? sectors.filter((x) => x !== id) : [...sectors, id]);

  async function submit() {
    if (!ob) return;
    setSaving(true);
    try {
      const policy: TreasuryPolicy = {
        ...ob.policy,
        allowedInstruments: ["efectivo", "caucion", ...sel],
        sectors: sel.includes("acciones") ? sectors : [],
        horizonMonths: horizon,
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
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">¿Cuánto querés que dure el plan?</p>
          <div className="flex flex-wrap gap-1.5">
            {HORIZONS.map((h) => (
              <button
                key={h.m}
                type="button"
                onClick={() => pickHorizon(h.m)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm",
                  horizon === h.m ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:border-silver",
                )}
              >
                {h.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-ink-muted">Con un año o más pueden entrar acciones y CEDEARs.</p>
        </div>
        <div className="rounded-xl border border-dashed border-line bg-canvas p-2">
          <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Siempre incluido: cubre tus pagos</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {FIXED.map((i) => <InstrumentTile key={i.id} info={i} on fixed />)}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {OPTIONAL.map((i) => (
            <InstrumentTile
              key={i.id}
              info={i}
              on={sel.includes(i.id)}
              onToggle={() => toggle(i.id)}
              disabled={i.id === "acciones" && !stocksOk}
              disabledText="Para acciones, elegí un plan de 1 año o más."
            >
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
          <Button onClick={submit} loading={saving}>Siguiente →</Button>
        </div>
      </div>
    </ChatCard>
  );
}

// ─────────── Comparación: 2 planes vs plazo fijo ───────────

const LINE_COLOR: Record<string, string> = {
  efectivo: "bg-slate-300",
  caucion: "bg-brand",
  fci_mm: "bg-silver",
  fci_rf: "bg-amber-400",
  bono: "bg-sky-500",
  acciones: "bg-red-400",
};


const fmtPct = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1).replace(".", ",")} %`;

export function CompareCard({ c, onChoose }: { c: PlanComparison; onChoose: (profile: PlanProfile) => void }) {
  const [chosen, setChosen] = useState<PlanProfile | null>(null);
  const [details, setDetails] = useState(false);
  const h = c.horizonMonths ?? 12;
  const hLabel = h === 24 ? "2 años" : h === 12 ? "1 año" : `${h} meses`;
  const at = (p: { projection: PlanComparison["options"][number]["projection"] }) => p.projection.find((x) => x.months === h) ?? p.projection[p.projection.length - 1];
  const quieta = c.benchmarks.find((b) => b.id === "quieta");
  const cols = c.options.length + 1;
  const row = "min-w-0";

  return (
    <ChatCard title={`Tu caja en ${hLabel}: ${cols === 3 ? "tres caminos" : "dos caminos"}, vos elegís.`}>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        <span>✓ En todos los planes tus pagos quedan cubiertos.</span>
        <span>Caja: <strong>{formatArs(c.principal)}</strong></span>
      </div>

      <div className={cn("grid gap-3", cols === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {/* Sin el tesorero (gris) */}
        <div className="row-span-8 grid min-w-0 grid-rows-subgrid gap-2 rounded-xl border border-line bg-canvas p-3 text-ink-muted">
          <div className={cn(row, "flex items-center justify-between gap-2")}>
            <h4 className="text-sm font-bold">Sin el tesorero</h4>
            <Pill>Sin riesgo</Pill>
          </div>
          <p className="text-[11px] uppercase tracking-wide">Ganancia estimada a {hLabel}</p>
          <p className="text-2xl font-bold tabular-nums">{formatArsCompact(quieta ? at(quieta).base : 0)}</p>
          <p className="text-xs">0 % anual · la plata queda quieta en la cuenta</p>
          <div><Pill>Punto de partida</Pill></div>
          <div className="h-2.5 rounded-full bg-silver-light" title="100 % en la cuenta" />
          <div className="flex h-8 items-center text-[11px]">Es lo que pasa si no hacés nada.</div>
          <div>{details && <p className="border-t border-line pt-2 text-xs">Tu plata no rinde nada mientras espera los pagos.</p>}</div>
        </div>

        {c.options.map((o) => {
          const p = at(o);
          const vsNone = quieta ? p.base - at(quieta).base : p.base;
          const isStocks = o.lines.some((l) => l.instrument === "acciones");
          const legend = o.lines.slice(0, 3).map((l) => l.label.replace(/^FCI /, "FCI ").split(" ").slice(0, 3).join(" "));
          return (
            <div key={o.profile} className="row-span-8 grid min-w-0 grid-rows-subgrid gap-2 rounded-xl border border-line bg-white p-3">
              <div className={cn(row, "flex items-center justify-between gap-2")}>
                <h4 className="text-sm font-bold text-ink">{o.label}</h4>
                <Pill className={o.risk === "bajo" ? TONE.low : o.risk === "medio" ? TONE.mid : TONE.high}>Riesgo {o.risk}</Pill>
              </div>
              <p className="text-[11px] uppercase tracking-wide text-ink-muted">Ganancia estimada a {hLabel}</p>
              <p className="text-2xl font-bold tabular-nums text-brand-deep">{formatArsCompact(p.base)}</p>
              <p className="text-xs text-ink-muted">
                Entre {formatArsCompact(p.pessimistic)} y {formatArsCompact(p.optimistic)} · {formatTna(o.tna)} anual
              </p>
              <div>{vsNone > 0 && <Pill className={TONE.low}>+{formatArsCompact(vsNone)} vs. sin el tesorero</Pill>}</div>
              <div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-canvas">
                  {o.lines.map((l) => (
                    <div key={l.label} className={LINE_COLOR[l.instrument]} style={{ width: `${(l.amount / c.principal) * 100}%` }} title={l.label} />
                  ))}
                </div>
                <p className="mt-1 line-clamp-1 text-[10px] text-ink-muted">
                  {legend.join(" · ")}{o.lines.length > 3 ? ` · +${o.lines.length - 3}` : ""}
                </p>
              </div>
              <Button
                variant={chosen === o.profile ? "secondary" : "primary"}
                size="sm"
                disabled={chosen !== null}
                onClick={() => {
                  setChosen(o.profile);
                  onChoose(o.profile);
                }}
                className="h-8"
              >
                {chosen === o.profile ? "Elegido ✓" : o.selected ? "Plan actual · usar" : "Usar este plan"}
              </Button>
              <div className="min-w-0">{details && (
                <div className="space-y-2 border-t border-line pt-2 text-xs text-ink-muted">
                  <ul className="space-y-0.5">
                    {o.lines.map((l) => (
                      <li key={l.label} className="flex items-center gap-1.5">
                        <span className={cn("size-2 shrink-0 rounded-full", LINE_COLOR[l.instrument])} />
                        <span className="flex-1 truncate text-ink">{l.label}</span>
                        <span className="tabular-nums">{formatArsCompact(l.amount)}</span>
                        <span className="w-12 text-right tabular-nums">{l.tna !== null ? formatTna(l.tna) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                  <p>{o.summary}</p>
                  <p><strong className="text-ink">Riesgo:</strong> {o.riskText}</p>
                  <p><strong className="text-ink">Liquidez:</strong> {o.liquidity}</p>
                  {o.extras.map((x) => <p key={x}>{x}</p>)}
                  {o.profile === "rendimiento" && c.onIdeas.length > 0 && (
                    <div className="rounded-lg bg-canvas p-2">
                      <p className="text-[11px] font-semibold text-ink">Obligaciones negociables · TIR según IOL</p>
                      {c.onIdeas.map((x) => (
                        <div key={x.symbol} className="flex gap-2 text-[11px]">
                          <span className="w-14 font-mono font-semibold text-ink">{x.symbol}</span>
                          <span className="flex-1">vence {x.maturityDate.split("-").reverse().join("/")}</span>
                          <span className="tabular-nums text-emerald-700">{formatTna(x.tir)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {isStocks && c.stockIdeas.length > 0 && (
                    <div className="rounded-lg bg-canvas p-2">
                      <p className="text-[11px] font-semibold text-ink">Acciones y CEDEARs · variación 90 días según IOL</p>
                      {c.stockIdeas.map((x) => (
                        <div key={x.symbol} className="flex gap-2 text-[11px]">
                          <span className="w-12 font-mono font-semibold text-ink">{x.symbol}</span>
                          <span className="flex-1 truncate">{x.name}</span>
                          <span className={cn("tabular-nums", x.return90d === null ? "" : x.return90d >= 0 ? "text-emerald-700" : "text-red-700")}>
                            {x.return90d === null ? "s/d" : fmtPct(x.return90d)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}</div>
            </div>
          );
        })}
      </div>

      <button type="button" onClick={() => setDetails(!details)} className="mt-3 text-xs font-medium text-ink underline-offset-2 hover:underline">
        {details ? "Ocultar detalle" : "Ver qué compra cada plan"}
      </button>
      <ul className="mt-2 space-y-0.5 text-[11px] text-ink-muted">
        {c.notes.map((n) => <li key={n}>{n}</li>)}
        <li>Estimación, no garantía. Las acciones usan el promedio histórico del S&amp;P 500 (no sale de IOL).</li>
      </ul>
      <Disclaimer kind="advice" className="mt-2" />
    </ChatCard>
  );
}

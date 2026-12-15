import Link from "next/link";
import { Icon, type IconName } from "@/components/layout/icons";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";

interface Start {
  icon: IconName;
  title: string;
  text: string;
  primary?: boolean;
}

const box = "group flex h-full w-full items-start gap-3 rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50 @2xl:flex-col";

/** Los tres caminos de la primera pantalla. */
export function StartCards({ busy, onDemo, onOwnData }: { busy: boolean; onDemo: () => void; onOwnData: () => void }) {
  return (
    <div className="@container w-full">
      <div className="grid gap-3 @2xl:grid-cols-3">
        <button type="button" disabled={busy} onClick={onDemo} className={cn(box, "border-brand bg-bubble text-white")}>
          <Body icon="play" title={tr("Ver la demo")} text={tr("Un clic: una empresa de ejemplo con su plan ya armado.")} primary />
        </button>
        <button type="button" disabled={busy} onClick={onOwnData} className={cn(box, "border-line bg-surface hover:border-silver")}>
          <Body icon="building" title={tr("Probar con mis datos")} text={tr("Cargá tu caja y tus pagos, a mano o desde un Excel.")} />
        </button>
        <Link href="/como-esta-hecho" className={cn(box, "border-line bg-surface hover:border-silver")}>
          <Body icon="layers" title={tr("Cómo está hecho")} text={tr("Arquitectura, qué hace la IA y qué hace el código.")} />
        </Link>
      </div>
    </div>
  );
}

function Body({ icon, title, text, primary }: Start) {
  return (
    <>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", primary ? "bg-white/15 text-iol" : "bg-accent-soft text-accent")}>
        <Icon name={icon} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{tr(title)}</span>
        <span className={cn("mt-0.5 block text-xs leading-relaxed", primary ? "text-white/70" : "text-ink-muted")}>{tr(text)}</span>
      </span>
    </>
  );
}

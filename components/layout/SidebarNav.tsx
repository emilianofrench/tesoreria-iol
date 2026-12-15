"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";
import { NAV_GROUPS, isActiveHref } from "./nav";
import { tr } from "@/lib/i18n";

interface NavListProps {
  /** `null` = ninguno activo (fallback mientras resuelve la ruta). */
  pathname: string | null;
  /** Para cerrar el menú mobile al elegir un módulo. */
  onNavigate?: () => void;
}

/** Lista de módulos agrupados, para fondo oscuro. */
export function NavList({ pathname, onNavigate }: NavListProps) {
  return (
    <nav aria-label={tr("Módulos")} className="flex flex-col gap-5">
      {NAV_GROUPS.map((group, gi) => (
        <div key={group.label ?? gi}>
          {group.label && (
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-white/40">{tr(group.label)}</p>
          )}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = pathname !== null && isActiveHref(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                      active ? "bg-white/12 font-medium text-white" : "text-white/70 hover:bg-white/6 hover:text-white",
                    )}
                  >
                    {active && <span aria-hidden className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-lavender" />}
                    <Icon name={item.icon} className={active ? "text-lavender" : "text-white/50 group-hover:text-white/80"} />
                    <span className="min-w-0">
                      <span className="block truncate">{tr(item.label)}</span>
                      {item.hint && (
                        <span className={cn("block truncate text-[11px]", active ? "text-white/60" : "text-white/35")}>
                          {tr(item.hint)}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

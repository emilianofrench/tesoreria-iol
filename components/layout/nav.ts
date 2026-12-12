import type { IconName } from "./icons";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Texto chico debajo del label (qué se hace ahí). */
  hint?: string;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

/** Módulos de la sidebar (docs/flujo.md). Si se agrega una página, se agrega acá. */
export const NAV_GROUPS: NavGroup[] = [
  {
    items: [{ href: "/", label: "Inicio", icon: "home" }],
  },
  {
    label: "Configuración",
    items: [
      { href: "/onboarding", label: "Empresa y política", icon: "building", hint: "Colchón, instrumentos y topes" },
      { href: "/datos", label: "Datos", icon: "upload", hint: "Calendario y flujo de caja" },
    ],
  },
  {
    label: "Tesorería",
    items: [
      { href: "/analisis", label: "Análisis", icon: "chart", hint: "Saldo proyectado a 90 días" },
      { href: "/plan", label: "Plan", icon: "layers", hint: "Tres capas y escalera" },
    ],
  },
  {
    label: "Ejecución",
    items: [
      { href: "/operar", label: "Operaciones", icon: "exchange", hint: "Preparar y confirmar en IOL" },
      { href: "/guardian", label: "Guardián", icon: "shield", hint: "Pagos imprevistos" },
      { href: "/chat", label: "Preguntale al tesorero", icon: "chat", hint: "Chat de solo lectura" },
    ],
  },
  {
    label: "Control",
    items: [{ href: "/audit", label: "Auditoría", icon: "list", hint: "Registro de cada acción" }],
  },
];

export function isActiveHref(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

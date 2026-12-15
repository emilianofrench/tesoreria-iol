import { useSyncExternalStore } from "react";

/** Qué se ve al lado del tesorero. */
export type View = "chat" | "calculator";

const PATH = "/calculadora";
const CHANGED = "tesoreria-vista";

const current = (): View => (window.location.pathname === PATH ? "calculator" : "chat");
const subscribe = (notify: () => void) => {
  window.addEventListener("popstate", notify);
  window.addEventListener(CHANGED, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(CHANGED, notify);
  };
};

/** La vista sale de la dirección: funcionan el botón "atrás" y los links compartidos, sin recargar la página. */
export const useView = (start: View) => useSyncExternalStore<View>(subscribe, current, () => start);

export function showView(view: View): void {
  if (current() === view) return;
  window.history.pushState(null, "", view === "calculator" ? PATH : "/");
  window.dispatchEvent(new Event(CHANGED));
}

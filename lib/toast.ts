/**
 * Store mínimo de toasts, sin React: lo puede llamar cualquier módulo (api-client incluido).
 * `<Toaster />` (components/ui/Toaster.tsx) se suscribe y los dibuja.
 */
export type ToastTone = "error" | "success" | "info";

export interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
  title?: string;
}

type Listener = () => void;

const DURATION_MS: Record<ToastTone, number> = { error: 7000, success: 4000, info: 4000 };
const MAX_TOASTS = 4;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

export function subscribeToasts(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts(): Toast[] {
  return toasts;
}

const EMPTY: Toast[] = [];
export function getServerToasts(): Toast[] {
  return EMPTY;
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

function push(tone: ToastTone, message: string, title?: string) {
  // No repetir el mismo mensaje si ya está en pantalla (ej. varias llamadas fallando a la vez).
  if (toasts.some((t) => t.tone === tone && t.message === message)) return;
  const id = nextId++;
  toasts = [...toasts, { id, tone, message, title }].slice(-MAX_TOASTS);
  emit();
  if (typeof window !== "undefined") {
    window.setTimeout(() => dismissToast(id), DURATION_MS[tone]);
  }
}

export const toast = {
  error: (message: string, title?: string) => push("error", message, title),
  success: (message: string, title?: string) => push("success", message, title),
  info: (message: string, title?: string) => push("info", message, title),
};

/**
 * Cliente HTTP tipado del front. Una función por endpoint de docs/contracts/api.md.
 *
 * - `NEXT_PUBLIC_USE_SAMPLES=true` → responde con data/samples/api/*.json (lib/api-samples.ts).
 * - Errores: siempre lanza `ApiClientError` (code, message, status, details) y, salvo
 *   `{ silent: true }`, muestra un toast con el `message` del back.
 *
 * Uso en un componente:
 *   const plan = await api.getPlan();
 *   try { await api.prepareOperation(id) } catch (e) { if (e instanceof ApiClientError && e.code === "REQUIRES_DDJJ") ... }
 */
import type {
  AuditEntry,
  BondsResponse,
  PlanComparison,
  ScenarioChange,
  ScenarioComparison,
  CalendarRow,
  CalendarRowInput,
  CalendarUploadResult,
  CanonicalColumn,
  ChatMessage,
  ChatResponse,
  CompanyProfile,
  ExplainResponse,
  FlowUploadResult,
  GuardianRequest,
  GuardianResult,
  LateCollectionRequest,
  LateCollectionResult,
  IolStatus,
  MarketSnapshot,
  Onboarding,
  Plan,
  ProposedOperation,
  TreasuryPolicy,
  Analysis,
} from "@/lib/contracts";
import { ApiClientError, errorMessage, isApiErrorBody } from "@/lib/api-errors";
import { toast } from "@/lib/toast";

export { ApiClientError } from "@/lib/api-errors";

export interface CallOptions {
  /** No mostrar el toast de error (la pantalla maneja el error a mano). */
  silent?: boolean;
  signal?: AbortSignal;
}

export type SampleFileName = "calendario.xlsx" | "calendario.csv" | "flujo.xlsx";
export type OnboardingSaveResult = Onboarding & { warnings?: string[] };

/** Se lee en cada llamada (en el navegador Next lo reemplaza en el build). */
export function usingSamples(): boolean {
  return process.env.NEXT_PUBLIC_USE_SAMPLES === "true";
}

// ─────────── Núcleo ───────────

type Method = "GET" | "POST" | "PUT";

async function request<T>(method: Method, path: string, body: unknown, opts: CallOptions): Promise<T> {
  const init: RequestInit = { method, signal: opts.signal, cache: "no-store", headers: { Accept: "application/json" } };
  if (body instanceof FormData) {
    init.body = body; // el navegador pone el boundary del multipart
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { ...init.headers, "Content-Type": "application/json" };
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch (err) {
    if (opts.signal?.aborted) throw err; // cancelada a propósito: no es un error para mostrar
    throw new ApiClientError("NETWORK", err instanceof Error ? err.message : "Error de red", 0);
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // Ej. la página HTML de 404 de Next: si no es OK, se resuelve abajo por status.
      if (res.ok) {
        throw new ApiClientError("UNKNOWN", `Respuesta inválida del servidor (${res.status}) en ${path}`, res.status);
      }
    }
  }

  if (!res.ok) {
    if (isApiErrorBody(data)) {
      throw new ApiClientError(data.error.code, data.error.message, res.status, data.error.details);
    }
    if (res.status === 404) {
      throw new ApiClientError("NOT_FOUND", `El endpoint ${method} ${path} todavía no existe`, 404);
    }
    throw new ApiClientError("UNKNOWN", `Error ${res.status} en ${method} ${path}`, res.status);
  }

  return data as T;
}

/** Ejecuta la llamada real o la de samples, y centraliza el toast de error. */
async function call<T>(real: () => Promise<T>, sample: () => Promise<T>, opts: CallOptions = {}): Promise<T> {
  try {
    return await (usingSamples() ? sample() : real());
  } catch (err) {
    const aborted = opts.signal?.aborted || (err instanceof DOMException && err.name === "AbortError");
    if (!opts.silent && !aborted) toast.error(errorMessage(err));
    throw err;
  }
}

async function loadSamples() {
  return (await import("@/lib/api-samples")).samples;
}

function fileForm(file: File): FormData {
  const form = new FormData();
  form.append("file", file);
  return form;
}

const op = (id: string, action: "prepare" | "send" | "check") =>
  `/api/operations/${encodeURIComponent(id)}/${action}`;

// ─────────── Endpoints ───────────

export const api = {
  // IOL y mercado
  getIolStatus: (o?: CallOptions) =>
    call<IolStatus>(() => request("GET", "/api/iol/status", undefined, o ?? {}), async () => (await loadSamples()).getIolStatus(), o),

  /** URL del botón "Conectar con IOL" (navegación completa: redirige al login de IOL y vuelve a `returnTo`). */
  iolConnectUrl: (returnTo = "/") => `/api/iol/connect?returnTo=${encodeURIComponent(returnTo)}`,

  disconnectIol: (o?: CallOptions) =>
    call<{ ok: boolean }>(() => request("POST", "/api/iol/disconnect", undefined, o ?? {}), async () => ({ ok: true }), o),

  /** "Empezar de cero": borra el estado de este navegador en el servidor. */
  resetSession: (o?: CallOptions) =>
    call<{ ok: boolean }>(() => request("POST", "/api/session/reset", undefined, o ?? {}), async () => ({ ok: true }), o),

  getMarket: (o?: CallOptions) =>
    call<MarketSnapshot>(() => request("GET", "/api/market", undefined, o ?? {}), async () => (await loadSamples()).getMarket(), o),

  // 1. Onboarding
  getOnboarding: (o?: CallOptions) =>
    call<Onboarding | null>(() => request("GET", "/api/onboarding", undefined, o ?? {}), async () => (await loadSamples()).getOnboarding(), o),

  getOnboardingDefaults: (o?: CallOptions) =>
    call<TreasuryPolicy>(
      () => request("GET", "/api/onboarding/defaults", undefined, o ?? {}),
      async () => (await loadSamples()).getOnboardingDefaults(),
      o,
    ),

  saveOnboarding: (body: { company: CompanyProfile; policy: TreasuryPolicy }, o?: CallOptions) =>
    call<OnboardingSaveResult>(
      () => request("PUT", "/api/onboarding", body, o ?? {}),
      async () => (await loadSamples()).saveOnboarding(body),
      o,
    ),

  // 2. Carga de datos
  uploadCalendar: (file: File, o?: CallOptions) =>
    call<CalendarUploadResult>(
      () => request("POST", "/api/upload/calendar", fileForm(file), o ?? {}),
      async () => (await loadSamples()).uploadCalendar(file),
      o,
    ),

  /** Carga a mano: reemplaza el calendario completo. */
  saveCalendar: (rows: CalendarRowInput[], o?: CallOptions) =>
    call<CalendarUploadResult>(
      () => request("PUT", "/api/upload/calendar", { rows }, o ?? {}),
      async () => ({ rows: rows.map((r, i) => ({ ...r, rowNumber: i + 1 })), errors: [], saved: true }),
      o,
    ),

  /** "¿Y si vendo 20 % menos?": compara el plan con otros supuestos, sin guardar nada. */
  getScenario: (change: ScenarioChange, o?: CallOptions) =>
    call<ScenarioComparison>(
      () => request("GET", `/api/plan/scenario?sales=${change.sales}&spend=${change.spend}&cushionDays=${change.cushionDays}`, undefined, o ?? {}),
      async () => {
        throw new ApiClientError("NOT_FOUND", "El comparador necesita el servidor.", 404);
      },
      o,
    ),

  /** Archivo .ics con los pagos y vencimientos del plan. */
  planIcsUrl: "/api/plan/ics",

  getCalendar: (o?: CallOptions) =>
    call<{ rows: CalendarRow[] } | null>(
      () => request("GET", "/api/upload/calendar", undefined, o ?? {}),
      async () => (await loadSamples()).getCalendar(),
      o,
    ),

  uploadFlow: (file: File, o?: CallOptions) =>
    call<FlowUploadResult>(
      () => request("POST", "/api/upload/flow", fileForm(file), o ?? {}),
      async () => (await loadSamples()).uploadFlow(file),
      o,
    ),

  confirmFlowMapping: (uploadId: string, mapping: Record<string, CanonicalColumn>, o?: CallOptions) =>
    call<FlowUploadResult>(
      () => request("POST", "/api/upload/flow/mapping", { uploadId, mapping }, o ?? {}),
      async () => (await loadSamples()).confirmFlowMapping(),
      o,
    ),

  /** URL para descargar un archivo de ejemplo (link "Descargar plantilla"). */
  sampleFileUrl: (name: SampleFileName) => `/api/samples/${name}`,

  /** Botón "Usar datos de ejemplo": baja el calendario de ejemplo y lo sube. */
  loadSampleCalendar: (o?: CallOptions) =>
    call<CalendarUploadResult>(
      async () => request("POST", "/api/upload/calendar", fileForm(await fetchSampleFile("calendario.xlsx", o)), o ?? {}),
      async () => (await loadSamples()).uploadCalendar(null),
      o,
    ),

  /** Ídem con el flujo de caja. */
  loadSampleFlow: (o?: CallOptions) =>
    call<FlowUploadResult>(
      async () => request("POST", "/api/upload/flow", fileForm(await fetchSampleFile("flujo.xlsx", o)), o ?? {}),
      async () => (await loadSamples()).uploadFlow(null),
      o,
    ),

  // 3. Detección
  getAnalysis: (o?: CallOptions) =>
    call<Analysis>(() => request("GET", "/api/analysis", undefined, o ?? {}), async () => (await loadSamples()).getAnalysis(), o),

  // 4-5. Plan
  createPlan: (o?: CallOptions) =>
    call<Plan>(() => request("POST", "/api/plan", undefined, o ?? {}), async () => (await loadSamples()).createPlan(), o),

  getPlan: (o?: CallOptions) =>
    call<Plan | null>(() => request("GET", "/api/plan", undefined, o ?? {}), async () => (await loadSamples()).getPlan(), o),

  explainPlan: (planId: string, o?: CallOptions) =>
    call<ExplainResponse>(
      () => request("POST", "/api/plan/explain", { planId }, o ?? {}),
      async () => (await loadSamples()).explainPlan(planId),
      o,
    ),

  // 6. Operaciones (cada una sale de un clic del usuario)
  getOperations: (o?: CallOptions) =>
    call<ProposedOperation[]>(() => request("GET", "/api/operations", undefined, o ?? {}), async () => (await loadSamples()).getOperations(), o),

  prepareOperation: (id: string, o?: CallOptions) =>
    call<ProposedOperation>(() => request("POST", op(id, "prepare"), undefined, o ?? {}), async () => (await loadSamples()).prepareOperation(id), o),

  sendOperation: (id: string, o?: CallOptions) =>
    call<ProposedOperation>(() => request("POST", op(id, "send"), undefined, o ?? {}), async () => (await loadSamples()).sendOperation(id), o),

  checkOperation: (id: string, o?: CallOptions) =>
    call<ProposedOperation>(() => request("POST", op(id, "check"), undefined, o ?? {}), async () => (await loadSamples()).checkOperation(id), o),

  // 7. Guardián
  runGuardian: (req: GuardianRequest, o?: CallOptions) =>
    call<GuardianResult>(() => request("POST", "/api/guardian", req, o ?? {}), async () => (await loadSamples()).runGuardian(), o),

  /** "¿Y si me pagan tarde?": atrasa una cobranza del calendario `delayDays` días. */
  runLateCollection: (req: LateCollectionRequest, o?: CallOptions) =>
    call<LateCollectionResult>(
      () => request("POST", "/api/guardian/late", req, o ?? {}),
      async () => {
        throw new Error("La cobranza atrasada necesita el servidor (no está en los datos de ejemplo).");
      },
      o,
    ),

  /** Dos planes (Prudente / Más rendimiento) contra plazo fijo y "dejarla quieta". */
  getComparison: (o?: CallOptions) =>
    call<PlanComparison>(() => request("GET", "/api/plan/compare", undefined, o ?? {}), async () => (await loadSamples()).getComparison(), o),

  // P2 · Bonos y letras (solo simulación)
  getBonds: (o?: CallOptions) =>
    call<BondsResponse>(() => request("GET", "/api/bonds", undefined, o ?? {}), async () => (await loadSamples()).getBonds(), o),

  // P2 · Chat "preguntale a tu tesorero" (manda el historial completo; el último mensaje es del usuario)
  chat: (messages: ChatMessage[], o?: CallOptions) =>
    call<ChatResponse>(() => request("POST", "/api/chat", { messages }, o ?? {}), async () => (await loadSamples()).chat(), o),

  // Audit
  getAudit: (limit = 50, o?: CallOptions) =>
    call<AuditEntry[]>(
      () => request("GET", `/api/audit?limit=${limit}`, undefined, o ?? {}),
      async () => (await loadSamples()).getAudit(limit),
      o,
    ),
};

async function fetchSampleFile(name: SampleFileName, o?: CallOptions): Promise<File> {
  let res: Response;
  try {
    res = await fetch(`/api/samples/${name}`, { signal: o?.signal });
  } catch (err) {
    if (o?.signal?.aborted) throw err;
    throw new ApiClientError("NETWORK", err instanceof Error ? err.message : "Error de red", 0);
  }
  if (!res.ok) throw new ApiClientError("NOT_FOUND", `No se pudo descargar el ejemplo ${name}`, res.status);
  return new File([await res.blob()], name);
}

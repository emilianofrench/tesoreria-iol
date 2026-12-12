/**
 * Modo samples (`NEXT_PUBLIC_USE_SAMPLES=true`): responde con `data/samples/api/*.json`
 * sin backend, para maquetar. Los JSON se importan bajo demanda, así no entran al bundle
 * cuando se usa la API real.
 *
 * Simula lo mínimo para que los flujos se puedan clickear: guarda el onboarding en memoria y
 * avanza la máquina de estados de las operaciones (prepare → awaiting_confirmation → check → executed).
 * Se reinicia al recargar la página.
 */
import type {
  AuditEntry,
  BondsResponse,
  PlanComparison,
  CalendarRow,
  CalendarUploadResult,
  ChatResponse,
  CompanyProfile,
  ExplainResponse,
  FlowUploadResult,
  GuardianResult,
  IolStatus,
  MarketSnapshot,
  Onboarding,
  OperationStatus,
  Plan,
  ProposedOperation,
  TreasuryPolicy,
  Analysis,
} from "@/lib/contracts";
import { ApiClientError } from "@/lib/api-errors";

const LATENCY_MS = 250;

function delay(ms = LATENCY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Los JSON importados tipan los literales como `string`: se castean al contrato. */
function as<T>(json: unknown): T {
  return structuredClone(json) as T;
}

// ─────────── Estado en memoria ───────────

let onboarding: Onboarding | null | undefined; // undefined = todavía no se leyó el sample
let operations: ProposedOperation[] | undefined;

async function loadOperations(): Promise<ProposedOperation[]> {
  if (!operations) {
    operations = as<ProposedOperation[]>((await import("@/data/samples/api/operations.json")).default);
  }
  return operations;
}

function findOperation(ops: ProposedOperation[], id: string): ProposedOperation {
  const op = ops.find((o) => o.id === id);
  if (!op) throw new ApiClientError("NOT_FOUND", `No existe la operación ${id}`, 404);
  return op;
}

function transition(op: ProposedOperation, status: OperationStatus, note: string) {
  op.status = status;
  op.history.push({ at: new Date().toISOString(), status, note: `${note} (samples)` });
}

// ─────────── Endpoints ───────────

export const samples = {
  async getIolStatus(): Promise<IolStatus> {
    await delay();
    return as((await import("@/data/samples/api/iol-status.json")).default);
  },

  async getMarket(): Promise<MarketSnapshot> {
    await delay();
    return as((await import("@/data/samples/api/market.json")).default);
  },

  async getOnboarding(): Promise<Onboarding | null> {
    await delay();
    if (onboarding === undefined) {
      onboarding = as<Onboarding>((await import("@/data/samples/api/onboarding.json")).default);
    }
    return onboarding === null ? null : structuredClone(onboarding);
  },

  async getOnboardingDefaults(): Promise<TreasuryPolicy> {
    await delay();
    return as((await import("@/data/samples/api/onboarding-defaults.json")).default);
  },

  async saveOnboarding(body: { company: CompanyProfile; policy: TreasuryPolicy }) {
    await delay();
    onboarding = { ...structuredClone(body), completedAt: new Date().toISOString() };
    return { ...structuredClone(onboarding), warnings: [] as string[] };
  },

  /** Un archivo con "error" en el nombre devuelve el sample con errores por fila. */
  async uploadCalendar(file: File | null): Promise<CalendarUploadResult> {
    await delay();
    if (file && /error/i.test(file.name)) {
      return as((await import("@/data/samples/api/calendar-upload-errors.json")).default);
    }
    return as((await import("@/data/samples/api/calendar-upload.json")).default);
  },

  async getCalendar(): Promise<{ rows: CalendarRow[] } | null> {
    await delay();
    const upload = as<CalendarUploadResult>((await import("@/data/samples/api/calendar-upload.json")).default);
    return { rows: upload.rows };
  },

  /** Un archivo con "raras" o "mapping" en el nombre devuelve `needs_mapping`. */
  async uploadFlow(file: File | null): Promise<FlowUploadResult> {
    await delay();
    if (file && /raras|mapping/i.test(file.name)) {
      return as((await import("@/data/samples/api/flow-upload-needs-mapping.json")).default);
    }
    return as((await import("@/data/samples/api/flow-upload.json")).default);
  },

  async confirmFlowMapping(): Promise<FlowUploadResult> {
    await delay();
    return as((await import("@/data/samples/api/flow-upload.json")).default);
  },

  async getAnalysis(): Promise<Analysis> {
    await delay();
    return as((await import("@/data/samples/api/analysis.json")).default);
  },

  async createPlan(): Promise<Plan> {
    await delay(600);
    return as((await import("@/data/samples/api/plan.json")).default);
  },

  async getPlan(): Promise<Plan | null> {
    await delay();
    return as((await import("@/data/samples/api/plan.json")).default);
  },

  async explainPlan(planId: string): Promise<ExplainResponse> {
    await delay(1200); // para ver el skeleton
    const res = as<ExplainResponse>((await import("@/data/samples/api/explain.json")).default);
    return { ...res, planId };
  },

  async getOperations(): Promise<ProposedOperation[]> {
    await delay();
    return structuredClone(await loadOperations());
  },

  async prepareOperation(id: string): Promise<ProposedOperation> {
    await delay(700);
    const op = findOperation(await loadOperations(), id);
    if (op.status === "proposed") {
      const url = `https://mcp.invertironline.com/confirm/${id}-ejemplo`;
      const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
      op.validation = {
        flow: "confirmation",
        confirmationUrl: url,
        expiresAt,
        netAmount: op.amount,
        raw: { confirmation_url: url, expires_at: expiresAt, sample: true },
      };
      op.confirmation = { url, expiresAt };
      transition(op, "awaiting_confirmation", "validate_* devolvió el link de confirmación");
    }
    return structuredClone(op);
  },

  async sendOperation(id: string): Promise<ProposedOperation> {
    await delay();
    const op = findOperation(await loadOperations(), id);
    if (op.status === "validated") transition(op, "sent", "Enviada a IOL");
    return structuredClone(op);
  },

  async checkOperation(id: string): Promise<ProposedOperation> {
    await delay(500);
    const op = findOperation(await loadOperations(), id);
    if (op.status === "awaiting_confirmation" || op.status === "sent") {
      transition(op, "executed", "Encontrada en get_activities");
    }
    return structuredClone(op);
  },

  async runGuardian(): Promise<GuardianResult> {
    await delay(500);
    return as((await import("@/data/samples/api/guardian.json")).default);
  },

  async getComparison(): Promise<PlanComparison> {
    await delay();
    return as((await import("@/data/samples/api/compare.json")).default);
  },

  async getBonds(): Promise<BondsResponse> {
    await delay();
    return as((await import("@/data/samples/api/bonds.json")).default);
  },

  async chat(): Promise<ChatResponse> {
    await delay(900);
    return as((await import("@/data/samples/api/chat.json")).default);
  },

  async getAudit(limit: number): Promise<AuditEntry[]> {
    await delay();
    return as<AuditEntry[]>((await import("@/data/samples/api/audit.json")).default).slice(0, limit);
  },
};

/** Solo para tests. */
export function resetSamples() {
  onboarding = undefined;
  operations = undefined;
}

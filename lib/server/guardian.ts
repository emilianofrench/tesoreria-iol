import type { GuardianResult, Plan, ProposedOperation } from "@/lib/contracts";
import { config } from "@/lib/config";
import { getIol } from "@/lib/iol";
import { MOCK_FCI_UNIT_PRICE } from "@/lib/iol/mock";
import { fail } from "@/lib/server/http";
import { computeAnalysis } from "@/lib/server/domain";
import { replaceProposed } from "@/lib/server/operations";
import { readJson } from "@/lib/server/store";

export function hourBA(): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", hour: "numeric", hour12: false }).format(new Date())) % 24;
}

/** Todo lo que necesita el guardián: plan vigente, análisis y la posición del FCI (real o la del plan). */
export async function guardianContext() {
  const plan = (await readJson<Plan>("plan")) ?? fail("MISSING_DATA", "Primero armá el plan.");
  const { analysis, onboarding, holidays } = await computeAnalysis();
  const asset = onboarding.policy.fciMoneyMarketAsset;
  // Posición real de FCI en IOL; si no hay, se usa lo que el plan pone en FCI (cuenta ficticia de la demo).
  const iol = getIol();
  const portfolio = await iol.getPortfolio().catch(() => null);
  const real = portfolio?.positions.find((p) => p.asset === asset);
  const planned = plan.suggestions.filter((s) => s.instrument === "fci_mm").reduce((a, s) => a + s.amount, 0);
  return { plan, analysis, onboarding, holidays, asset, real, iolMock: iol.mock, fciPosition: real?.valuation ?? planned };
}

/** Si el resultado incluye un rescate de FCI, lo deja propuesto como operación ejecutable (con confirmación). */
export async function proposeRescue(result: GuardianResult, ctx: Awaited<ReturnType<typeof guardianContext>>, note?: string): Promise<void> {
  const { asset, real, iolMock, onboarding } = ctx;
  const rescue = result.actions.find((a) => a.source === "fci_rescate");
  if (!rescue || !asset) return;
  // Con IOL real solo se propone el rescate si el fondo está en la cartera (si no, no hay cuotapartes que rescatar).
  if (!real && !iolMock) {
    result.message += ` Ojo: hoy no tenés cuotapartes de ${asset} en IOL; para poder rescatarlo, primero suscribí el FCI desde Operaciones.`;
    return;
  }
  // Tramo ejecutable con el tope por operación; el resto se rescata en más operaciones.
  const cap = Math.min(onboarding.policy.maxPerOperation, config.maxOperationArs);
  const amount = Math.min(rescue.amount, cap);
  // IOL rescata en cuotapartes. Sin tenencia real (cuenta ficticia del mock) se usa el valor de cuotaparte del mock.
  const unitPrice = real?.unitPrice ?? (iolMock ? MOCK_FCI_UNIT_PRICE : undefined);
  const quantity = unitPrice ? Math.ceil((amount / unitPrice) * 100) / 100 : undefined;
  const op: ProposedOperation = {
    id: `op-guard-${Date.now().toString(36)}`,
    kind: "fci_redemption", asset, amount, quantity, isTotal: real ? (real.valuation ?? 0) <= amount : undefined,
    source: "guardian", status: "proposed",
    history: [{ at: new Date().toISOString(), status: "proposed", note: amount < rescue.amount ? `tramo de ${amount} de ${rescue.amount} por el tope` : note }],
  };
  await replaceProposed("guardian", [op]);
  rescue.operationId = op.id;
}

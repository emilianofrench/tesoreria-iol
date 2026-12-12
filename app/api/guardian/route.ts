import { z } from "zod";
import type { GuardianResult, Plan, ProposedOperation } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { getIol } from "@/lib/iol";
import { MOCK_FCI_UNIT_PRICE } from "@/lib/iol/mock";
import { guard } from "@/lib/engine/guardian";
import { isValidIsoDate } from "@/lib/engine/businessDays";
import { fail, handle } from "@/lib/server/http";
import { computeAnalysis } from "@/lib/server/domain";
import { config } from "@/lib/config";
import { replaceProposed } from "@/lib/server/operations";
import { readJson } from "@/lib/server/store";

const body = z.object({
  amount: z.number().int().positive(),
  date: z.string().refine(isValidIsoDate, "Fecha inválida (AAAA-MM-DD)"),
  concept: z.string().optional(),
});

function hourBA(): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", hour: "numeric", hour12: false }).format(new Date())) % 24;
}

export const POST = handle(async (req: Request): Promise<GuardianResult> => {
  const request = body.parse(await req.json());
  const plan = (await readJson<Plan>("plan")) ?? fail("MISSING_DATA", "Primero armá el plan.");
  const { analysis, onboarding, holidays } = await computeAnalysis();
  const asset = onboarding.policy.fciMoneyMarketAsset;

  // Posición real de FCI en IOL; si no hay, se usa lo que el plan pone en FCI (cuenta ficticia de la demo).
  const iol = getIol();
  const portfolio = await iol.getPortfolio().catch(() => null);
  const real = portfolio?.positions.find((p) => p.asset === asset);
  const planned = plan.suggestions.filter((s) => s.instrument === "fci_mm").reduce((a, s) => a + s.amount, 0);
  const fciPosition = real?.valuation ?? planned;

  const result = guard({ plan, analysis, request, fciPosition, fciTna: onboarding.policy.fciEstimatedTna, holidays, hourBA: hourBA() });

  // Propone el rescate como operación ejecutable (con confirmación en /operar).
  const rescue = result.actions.find((a) => a.source === "fci_rescate");
  // Con IOL real solo se propone el rescate si el fondo está en la cartera (si no, no hay cuotapartes que rescatar).
  if (rescue && asset && !real && !iol.mock) {
    result.message += ` Ojo: hoy no tenés cuotapartes de ${asset} en IOL; para poder rescatarlo, primero suscribí el FCI desde Operaciones.`;
  }
  if (rescue && asset && (real || iol.mock)) {
    // Tramo ejecutable con el tope por operación; el resto se rescata en más operaciones.
    const cap = Math.min(onboarding.policy.maxPerOperation, config.maxOperationArs);
    const amount = Math.min(rescue.amount, cap);
    // IOL rescata en cuotapartes. Sin tenencia real (cuenta ficticia del mock) se usa el valor de cuotaparte del mock;
    // con IOL real y sin tenencia queda undefined y el prepare lo rechaza (no hay qué rescatar).
    const unitPrice = real?.unitPrice ?? (iol.mock ? MOCK_FCI_UNIT_PRICE : undefined);
    const quantity = unitPrice ? Math.ceil((amount / unitPrice) * 100) / 100 : undefined;
    const op: ProposedOperation = {
      id: `op-guard-${Date.now().toString(36)}`,
      kind: "fci_redemption", asset, amount, quantity, isTotal: real ? (real.valuation ?? 0) <= amount : undefined,
      source: "guardian", status: "proposed", history: [{ at: new Date().toISOString(), status: "proposed", note: amount < rescue.amount ? `tramo de ${amount} de ${rescue.amount} por el tope` : request.concept }],
    };
    await replaceProposed("guardian", [op]);
    rescue.operationId = op.id;
  }
  await audit({ action: "guardian", params: request, response: result, reason: result.message });
  return result;
});

import "server-only";
import type { OperationStatus, ProposedOperation } from "@/lib/contracts";
import { getIol, IolError } from "@/lib/iol";
import { audit } from "@/lib/audit";
import { todayBA } from "@/lib/holidays";
import { fail } from "./http";
import { readJson, writeJson } from "./store";
import { requireOnboarding } from "./domain";
import { config } from "@/lib/config";

/** Máquina de estados de las operaciones (ver docs/contracts/api.md §6). */

export async function listOperations(): Promise<ProposedOperation[]> {
  return (await readJson<ProposedOperation[]>("operations")) ?? [];
}

async function save(ops: ProposedOperation[]) {
  await writeJson("operations", ops);
}

/** Reemplaza las operaciones `proposed` de una fuente por las nuevas; no toca las que avanzaron. */
export async function replaceProposed(source: ProposedOperation["source"], fresh: ProposedOperation[]): Promise<ProposedOperation[]> {
  const ops = await listOperations();
  const kept = ops.filter((o) => !(o.source === source && o.status === "proposed"));
  const ids = new Set(kept.map((o) => o.id));
  const stamp = Date.now().toString(36);
  const merged = [...kept, ...fresh.map((o) => (ids.has(o.id) ? { ...o, id: `${o.id}-${stamp}` } : o))];
  await save(merged);
  for (const o of fresh) await audit({ action: "propose", operationId: o.id, params: o, response: null, reason: `propuesta (${source})` });
  return merged;
}

async function mutate(id: string, fn: (op: ProposedOperation) => Promise<void>): Promise<ProposedOperation> {
  const ops = await listOperations();
  const op = ops.find((o) => o.id === id) ?? fail("NOT_FOUND", `No existe la operación ${id}`);
  try {
    await fn(op);
  } finally {
    await save(ops);
  }
  return op;
}

function setStatus(op: ProposedOperation, status: OperationStatus, note?: string) {
  op.status = status;
  op.history.push({ at: new Date().toISOString(), status, note });
}

/** Tope efectivo = min(política, servidor). El adaptador vuelve a chequear MAX_OPERATION_ARS. */
async function cap(): Promise<number> {
  const ob = await requireOnboarding();
  return Math.min(ob.policy.maxPerOperation, config.maxOperationArs);
}

export function prepare(id: string): Promise<ProposedOperation> {
  return mutate(id, async (op) => {
    if (op.status !== "proposed" && op.status !== "rejected" && op.status !== "expired") {
      fail("VALIDATION", `La operación está en estado ${op.status}; no se puede volver a preparar.`);
    }
    const max = await cap();
    if ((op.amount ?? 0) > max) fail("OVER_LIMIT", `El monto supera el tope por operación de $${max}.`);
    const iol = getIol();
    if (op.kind === "fci_redemption" && !op.isTotal && !(op.quantity && op.quantity > 0)) {
      await toCuotapartes(op);
    }
    try {
      const v =
        op.kind === "caucion"
          ? await iol.validateCaucion({ amount: op.amount!, days: op.days! })
          : op.kind === "fci_subscription"
            ? await iol.validateFciSubscription({ asset: op.asset!, amount: op.amount! })
            : op.kind === "stock_buy"
              ? await iol.validateStockBuy({ asset: op.asset!, amount: op.amount! })
              : await iol.validateFciRedemption({ asset: op.asset!, quantity: op.quantity, isTotal: op.isTotal, estimatedArs: op.amount ?? 0 });
      op.validation = v;
      if (op.kind === "stock_buy" && !(v.flow === "confirmation" && v.confirmationUrl)) {
        setStatus(op, "rejected", "La compra de acciones solo se confirma con el link de IOL");
        fail("VALIDATION", "Las compras de acciones se confirman solo con el link de IOL: pasá la cuenta al modo “Confirmar operaciones”.");
      }
      if (v.flow === "confirmation" && v.confirmationUrl) {
        op.confirmation = { url: v.confirmationUrl, expiresAt: v.expiresAt ?? new Date(Date.now() + 10 * 60_000).toISOString() };
        setStatus(op, "awaiting_confirmation", "IOL devolvió link de confirmación");
      } else {
        setStatus(op, "validated", "validation_id recibido (modo automático)");
      }
    } catch (err) {
      if (err instanceof IolError && (err.code === "IOL_REJECTED" || err.code === "BELOW_MINIMUM")) {
        setStatus(op, "rejected", err.message);
      }
      throw err;
    }
  });
}

export function send(id: string): Promise<ProposedOperation> {
  return mutate(id, async (op) => {
    if (op.status === "awaiting_confirmation") {
      if (op.confirmation && Date.parse(op.confirmation.expiresAt) < Date.now()) setStatus(op, "expired", "venció el link");
      return; // el usuario confirma en IOL con el link
    }
    if (op.kind === "stock_buy") fail("VALIDATION", "Las compras de acciones se confirman solo con el link de IOL.");
    if (op.status !== "validated" || !op.validation?.validationId) {
      fail("VALIDATION", "Primero hay que preparar (validar) la operación.");
    }
    const iol = getIol();
    const validationId = op.validation!.validationId!;
    const res =
      op.kind === "caucion"
        ? await iol.placeCaucion({ validationId, amount: op.amount!, days: op.days! })
        : op.kind === "fci_subscription" || op.kind === "stock_buy"
          ? await iol.subscribeFci({ validationId, asset: op.asset!, amount: op.amount! })
          : await iol.redeemFci({ validationId, asset: op.asset!, quantity: op.quantity, isTotal: op.isTotal, estimatedArs: op.amount ?? 0 });
    if (res.orderId) op.iolTransactionId = res.orderId;
    setStatus(op, "sent", "enviada a IOL");
  });
}

/** Busca la operación en get_activities de hoy; si hay transaction_id, consulta get_order_status. */
export function check(id: string): Promise<ProposedOperation> {
  return mutate(id, async (op) => {
    const iol = getIol();
    if (iol.mock && (op.status === "awaiting_confirmation" || op.status === "sent")) {
      setStatus(op, "executed", "mock: se da por ejecutada");
      return;
    }
    const today = todayBA();
    const acts = await iol.getActivities(today, today);
    const kindRe = op.kind === "caucion" ? /cauci/i : op.kind === "stock_buy" ? new RegExp(`compra|buy|${op.asset ?? "acci"}`, "i") : /fci|fondo|suscrip|rescat/i;
    const match = acts.find((a) => {
      const text = JSON.stringify(a);
      const amounts = Object.values(a).filter((v): v is number => typeof v === "number");
      return kindRe.test(text) && (op.amount === undefined || amounts.some((n) => Math.abs(Math.abs(n) - op.amount!) <= 1));
    });
    let detail: unknown = null;
    if (match) {
      const tid = Object.entries(match).find(([k, v]) => /transaction_?id|order_?id|^id$/i.test(k) && typeof v === "number")?.[1];
      if (typeof tid === "number") {
        op.iolTransactionId = tid;
        detail = await iol.getOrderStatus(tid).catch(() => null);
      }
      setStatus(op, "executed", "encontrada en movimientos de IOL");
    }
    await audit({ action: "status", operationId: op.id, params: { today }, response: { match: match ?? null, detail }, reason: match ? "ejecutada" : "sin novedades" });
  });
}

/** IOL rescata en cuotapartes: convierte el monto en pesos con el valor de la cuotaparte de la cartera. */
async function toCuotapartes(op: ProposedOperation) {
  const pf = await getIol().getPortfolio();
  const pos = pf.positions.find((p) => p.asset.toUpperCase() === (op.asset ?? "").toUpperCase());
  if (!pos || pos.quantity <= 0) {
    return fail("VALIDATION", `No tenés cuotapartes de ${op.asset} en la cartera de IOL: primero hay que suscribir el fondo.`);
  }
  const unit = pos.unitPrice ?? (pos.valuation && pos.quantity ? pos.valuation / pos.quantity : null);
  if (!unit || unit <= 0) return fail("VALIDATION", `IOL no informó el valor de la cuotaparte de ${op.asset}.`);
  const want = op.amount ?? 0;
  if (want >= (pos.valuation ?? unit * pos.quantity)) {
    op.isTotal = true;
    op.quantity = undefined;
  } else {
    op.quantity = Math.min(pos.quantity, Math.ceil((want / unit) * 10_000) / 10_000);
  }
}

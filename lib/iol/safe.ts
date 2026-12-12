import type { Ars } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import type { IolAdapter } from "./adapter";
import { IolError, toIolError } from "./errors";

/**
 * Envuelve cualquier adaptador (real o mock) con las reglas no negociables:
 *  - tope duro MAX_OPERATION_ARS en TODA validación y ejecución;
 *  - mínimo de IOL para caución (min_amount de get_caucion_rate);
 *  - audit log de cada validación, envío y resultado (también de los rechazos).
 */
export function withSafety(inner: IolAdapter, opts: { maxOperationArs: Ars }): IolAdapter {
  const checkLimit = (amount: Ars, what: string) => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new IolError("VALIDATION", `Monto inválido para ${what}: ${amount}`);
    }
    if (amount > opts.maxOperationArs) {
      throw new IolError("OVER_LIMIT", `El monto $${amount} supera el tope por operación de $${opts.maxOperationArs}.`, {
        amount, max: opts.maxOperationArs,
      });
    }
  };

  async function audited<T>(action: "validate" | "send", tool: string, params: object, run: () => Promise<T>): Promise<T> {
    try {
      const res = await run();
      await audit({ action, params: { tool, ...params }, response: res, reason: "ok" });
      return res;
    } catch (err) {
      const e = toIolError(err);
      await audit({ action, params: { tool, ...params }, response: { code: e.code, details: e.details }, reason: e.message });
      throw e;
    }
  }

  return {
    ...inner,
    mock: inner.mock,
    getStatus: () => inner.getStatus(),

    validateCaucion: (a) =>
      audited("validate", "validate_caucion", a, async () => {
        checkLimit(a.amount, "caución");
        if (!Number.isInteger(a.days) || a.days < 1) throw new IolError("VALIDATION", `Plazo inválido: ${a.days}`);
        const q = await inner.getCaucionQuote(a.days);
        if (a.amount < q.minAmount) {
          throw new IolError("BELOW_MINIMUM", `IOL exige un mínimo de $${q.minAmount} para caución a ${a.days} días.`, {
            amount: a.amount, min: q.minAmount,
          });
        }
        return inner.validateCaucion(a);
      }),
    validateFciSubscription: (a) =>
      audited("validate", "validate_fci_subscription", a, async () => {
        checkLimit(a.amount, "suscripción FCI");
        return inner.validateFciSubscription(a);
      }),
    validateFciRedemption: (a) =>
      audited("validate", "validate_fci_redemption", a, async () => {
        checkLimit(a.estimatedArs, "rescate FCI");
        if (!a.isTotal && !(a.quantity && a.quantity > 0)) {
          throw new IolError("VALIDATION", "Indicá cuotapartes (quantity) o rescate total.");
        }
        return inner.validateFciRedemption(a);
      }),

    validateStockBuy: (a) =>
      audited("validate", "validate_order", a, async () => {
        checkLimit(a.amount, "compra de acciones");
        if (!/^[A-Z0-9.]{1,10}$/.test(a.asset)) throw new IolError("VALIDATION", `Especie inválida: ${a.asset}`);
        return inner.validateStockBuy(a);
      }),

    placeCaucion: (a) =>
      audited("send", "place_caucion", a, async () => {
        checkLimit(a.amount, "caución");
        return inner.placeCaucion(a);
      }),
    subscribeFci: (a) =>
      audited("send", "subscribe_fci", a, async () => {
        checkLimit(a.amount, "suscripción FCI");
        return inner.subscribeFci(a);
      }),
    redeemFci: (a) =>
      audited("send", "redeem_fci", a, async () => {
        checkLimit(a.estimatedArs, "rescate FCI");
        return inner.redeemFci(a);
      }),
  };
}

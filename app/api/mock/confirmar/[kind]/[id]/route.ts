import { config } from "@/lib/config";
import { requestLang, serverTranslate } from "@/lib/i18n/server";

/**
 * Página de confirmación SIMULADA (solo con IOL_MOCK=true). Reemplaza al link de un solo
 * uso que devuelve IOL en modo "Confirmar operaciones". No ejecuta nada.
 */
const LABEL: Record<string, string> = {
  caucion: "Caución colocadora",
  "fci-suscripcion": "Suscripción a FCI",
  "fci-rescate": "Rescate de FCI",
  accion: "Compra de acción / CEDEAR",
};

export async function GET(_req: Request, ctx: RouteContext<"/api/mock/confirmar/[kind]/[id]">) {
  if (!config.iolMock) return new Response("No disponible", { status: 404 });
  const { kind, id } = await ctx.params;
  const say = await serverTranslate();
  const title = say(LABEL[kind] ?? "Operación");
  const safeId = id.replace(/[^a-z0-9]/gi, "");
  const html = `<!doctype html><html lang="${await requestLang()}"><head><meta charset="utf-8"><title>${say("Confirmación simulada")}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body{margin:0;font-family:Inter,system-ui,sans-serif;background:#F4F2F7;color:#1C1426;display:grid;place-items:center;min-height:100vh}
  .card{background:#fff;border-radius:16px;padding:32px;max-width:420px;box-shadow:0 4px 24px #3B1A6B1a;text-align:center}
  .badge{display:inline-block;background:#EDE5F9;color:#3B1A6B;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:600}
  h1{font-size:20px;margin:16px 0 8px} p{color:#5b5266;font-size:14px;line-height:1.5}
  button{background:#6A2BB8;color:#fff;border:0;border-radius:10px;padding:12px 20px;font-size:15px;font-weight:600;cursor:pointer;margin-top:12px}
  .ok{display:none;color:#1a7f4b;font-weight:600;margin-top:16px}
</style></head><body><div class="card">
  <span class="badge">${say("MODO SIMULADO · no es IOL")}</span>
  <h1>${say("Confirmar")}: ${title}</h1>
  <p>${say("En la cuenta real, este paso es el link de confirmación de un solo uso de IOL. Acá no se mueve plata.")}</p>
  <p style="font-size:12px">${say("Operación")} ${safeId}</p>
  <button onclick="document.querySelector('.ok').style.display='block';this.disabled=true">${say("Confirmar")}</button>
  <div class="ok">${say("✓ Confirmada. Volvé a la app y tocá “Verificar estado”.")}</div>
</div></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

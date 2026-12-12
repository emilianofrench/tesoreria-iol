import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, api } from "@/lib/api-client";
import { resetSamples } from "@/lib/api-samples";
import { dismissToast, getToasts } from "@/lib/toast";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function clearToasts() {
  for (const t of getToasts()) dismissToast(t.id);
}

describe("api-client · API real", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_USE_SAMPLES", "false");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    clearToasts();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("devuelve el JSON tipado y usa el endpoint del contrato", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ connected: true, mock: true, accessMode: "confirm" }));
    const status = await api.getIolStatus();
    expect(status.accessMode).toBe("confirm");
    expect(fetchMock).toHaveBeenCalledWith("/api/iol/status", expect.objectContaining({ method: "GET" }));
  });

  it("manda el body como JSON en PUT/POST", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ covered: true }));
    await api.runGuardian({ amount: 5_000_000, date: "2026-12-14" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/guardian");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ amount: 5_000_000, date: "2026-12-14" });
  });

  it("sube archivos como multipart con el campo file", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ rows: [], errors: [], saved: true }));
    await api.uploadCalendar(new File(["fecha,concepto"], "calendario.csv"));
    const init = fetchMock.mock.calls[0][1];
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("file")).toBeInstanceOf(File);
  });

  it("convierte un ApiError en ApiClientError y muestra un toast con el message", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { code: "OVER_LIMIT", message: "Supera el tope de $150.000", details: { max: 150000 } } }, 409),
    );
    const err = await api.prepareOperation("op-1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ code: "OVER_LIMIT", status: 409, details: { max: 150000 } });
    expect(getToasts().map((t) => t.message)).toEqual(["Supera el tope de $150.000"]);
  });

  it("con silent no muestra toast", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: "REQUIRES_DDJJ", message: "Pide DDJJ" } }, 409));
    await expect(api.prepareOperation("op-1", { silent: true })).rejects.toMatchObject({ code: "REQUIRES_DDJJ" });
    expect(getToasts()).toHaveLength(0);
  });

  it("un 404 sin ApiError es NOT_FOUND (endpoint todavía no implementado)", async () => {
    fetchMock.mockResolvedValue(new Response("<html>404</html>", { status: 404 }));
    await expect(api.getPlan({ silent: true })).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("un fallo de red es NETWORK", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(api.getMarket({ silent: true })).rejects.toMatchObject({ code: "NETWORK", status: 0 });
  });

  it("escapa el id en las rutas de operaciones", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "a/b", status: "executed" }));
    await api.checkOperation("a/b");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/operations/a%2Fb/check");
  });

  it("getBonds y chat usan GET /api/bonds y POST /api/chat con el historial", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({}));
    await api.getBonds();
    await api.chat([{ role: "user", content: "¿Cuántos días tengo cubiertos?" }]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/bonds");
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(String(init?.body))).toEqual({ messages: [{ role: "user", content: "¿Cuántos días tengo cubiertos?" }] });
  });
});

describe("api-client · samples", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_USE_SAMPLES", "true");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    resetSamples();
    clearToasts();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("responde con data/samples/api sin llamar a fetch", async () => {
    const [status, plan] = await Promise.all([api.getIolStatus(), api.getPlan()]);
    expect(status.connected).toBe(true);
    expect(plan?.projectionDisclaimer).toBe("estimación, no garantía");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("bonos y chat responden con sus samples", async () => {
    const [bonds, chat] = await Promise.all([api.getBonds(), api.chat([{ role: "user", content: "hola" }])]);
    expect(bonds.disclaimer).toBe("estimación, no garantía");
    expect(chat.reply.length).toBeGreaterThan(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("simula la máquina de estados: prepare → awaiting_confirmation → check → executed", async () => {
    const prepared = await api.prepareOperation("op-caucion-7d");
    expect(prepared.status).toBe("awaiting_confirmation");
    expect(prepared.confirmation?.url).toMatch(/^https:\/\//);

    const checked = await api.checkOperation("op-caucion-7d");
    expect(checked.status).toBe("executed");

    const list = await api.getOperations();
    expect(list.find((o) => o.id === "op-caucion-7d")?.status).toBe("executed");
  });

  it("guarda el onboarding en memoria", async () => {
    const before = await api.getOnboarding();
    expect(before).not.toBeNull();
    await api.saveOnboarding({ company: { ...before!.company, name: "Otra SRL" }, policy: before!.policy });
    expect((await api.getOnboarding())?.company.name).toBe("Otra SRL");
  });

  it("un archivo con 'error' en el nombre devuelve los errores por fila", async () => {
    const res = await api.uploadCalendar(new File([""], "calendario-con-error.csv"));
    expect(res.saved).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it("una operación inexistente es NOT_FOUND", async () => {
    await expect(api.prepareOperation("no-existe", { silent: true })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

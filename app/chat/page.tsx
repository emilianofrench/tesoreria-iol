"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Markdown } from "@/components/app/Markdown";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, Badge, Button, Card, Disclaimer, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { ApiClientError, errorMessage } from "@/lib/api-errors";
import { cn } from "@/lib/cn";
import type { ChatMessage, ChatResponse } from "@/lib/contracts";

const TOOL_LABEL: Record<string, string> = {
  ver_saldo_iol: "consultó el saldo en IOL",
  ver_analisis: "consultó el análisis",
  ver_plan: "consultó el plan",
  ver_tasa_caucion: "consultó la tasa de caución",
  simular_imprevisto: "simuló el imprevisto",
  ver_alternativas_bonos: "consultó las letras",
  ver_operaciones: "consultó las operaciones",
};

const SUGGESTED = ["¿Cuántos días tengo cubiertos?", "¿Y si mañana pago $5 M?", "¿Y si el 20/12 tengo que pagar $8 M?", "¿Me conviene una LECAP?"];

type Turn = ChatMessage & { toolCalls?: ChatResponse["toolCalls"] };

export default function ChatPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; missingKey: boolean } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, loading]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;
    const history: Turn[] = [...turns, { role: "user", content }];
    setTurns(history);
    setInput("");
    setError(null);
    setLoading(true);
    try {
      const res = await api.chat(
        history.map(({ role, content }) => ({ role, content })),
        { silent: true },
      );
      setTurns([...history, { role: "assistant", content: res.reply, toolCalls: res.toolCalls }]);
    } catch (err) {
      setError({ message: errorMessage(err), missingKey: err instanceof ApiClientError && err.code === "MISSING_DATA" });
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Preguntale a tu tesorero"
        subtitle="Responde con tus datos y las tasas de IOL. Solo puede consultar: no opera ni crea operaciones."
        actions={<Badge tone="brand">Solo lectura</Badge>}
      />

      <Card padding="none" className="flex min-h-[480px] flex-col">
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          {turns.length === 0 && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
              <p className="text-sm text-ink-muted">Probá con alguna de estas preguntas:</p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTED.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void send(q)}
                    className="rounded-full border border-brand/30 bg-white px-3 py-1.5 text-sm text-brand hover:bg-lavender"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} className={cn("flex flex-col gap-1.5", t.role === "user" ? "items-end" : "items-start")}>
              {t.toolCalls && t.toolCalls.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {t.toolCalls.map((c, j) => (
                    <Badge key={j} tone="info" title={JSON.stringify(c.input)}>
                      {TOOL_LABEL[c.name] ?? c.name}
                    </Badge>
                  ))}
                </div>
              )}
              <div
                className={cn(
                  "max-w-[80%] rounded-2xl px-4 py-3",
                  t.role === "user" ? "bg-brand text-sm text-white" : "border border-line bg-canvas",
                )}
              >
                {t.role === "user" ? t.content : <Markdown text={t.content} />}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-sm text-ink-muted">
              <Spinner /> El tesorero está consultando tus datos…
            </div>
          )}
          {error && (
            <Alert tone={error.missingKey ? "warning" : "danger"} title={error.missingKey ? "El chat no está disponible" : undefined}>
              {error.missingKey ? "El chat necesita la clave de la API de Claude (ANTHROPIC_API_KEY) en el servidor. El resto de la app funciona sin ella." : error.message}
            </Alert>
          )}
          <div ref={bottom} />
        </div>
        <form onSubmit={onSubmit} className="flex gap-2 border-t border-line p-3">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribí tu pregunta…"
            className="h-10 flex-1 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
          <Button type="submit" loading={loading} disabled={!input.trim()}>
            Enviar
          </Button>
        </form>
      </Card>
      <Disclaimer />
    </div>
  );
}

"use client";

import Link from "next/link";
import { Brand } from "@/components/layout/Brand";
import { CashCalendar } from "./CashCalendar";
import { TesorerIALogo } from "@/components/layout/IolyLogo";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CalculatorPanel } from "@/components/calculator/CalculatorPanel";
import { BondsSection } from "@/components/app/BondsSection";
import { Markdown } from "@/components/app/Markdown";
import { MappingModal } from "@/components/app/MappingModal";
import { PaymentsEditor } from "@/components/app/PaymentsEditor";
import { OperationsPanel } from "@/components/app/OperationsPanel";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { IolStatusPill } from "@/components/layout/IolStatusPill";
import { DisplayControls } from "@/components/layout/Theme";
import { Icon, type IconName } from "@/components/layout/icons";
import { Badge, Button, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { trackEvent } from "@/lib/events";
import { ApiClientError, errorMessage } from "@/lib/api-errors";
import { cn } from "@/lib/cn";
import type {
  Analysis,
  CalendarRow,
  CalendarRowInput,
  ChatMessage,
  ChatResponse,
  FlowUploadResult,
  IolStatus,
  PlanComparison,
  PlanProfile,
  ScenarioChange,
  ScenarioComparison,
  GuardianResult,
  LateCollectionResult,
  Onboarding,
  Plan,
  ProposedOperation,
  RowError,
} from "@/lib/contracts";
import { formatArs, formatArsCompact, formatDate, formatDateShort } from "@/lib/format";
import { AnalysisCard, CalendarCard, ChatCard, CompanyFormCard, GuardianCard, GuardianFormCard, LadderCard, LateFormCard, ProjectionChatCard, SummaryCard } from "./cards";
import { CompareCard, PreferencesCard } from "./plan-cards";
import { ScenarioCard } from "./ScenarioCard";
import { StartCards } from "./StartCards";
import { showView, useView, type View } from "./view";
import { hush, setVoice, speak, useVoice } from "./voice";
import { detectIntent, nextWeekday, todayBA, type Intent } from "./intents";
import type { Gesture, GestureKind } from "./avatar-gestures";
import { TreasurerAvatar, type AvatarMood } from "./TreasurerAvatar";
import { langReady, tr, tx } from "@/lib/i18n";

type Stage = "loading" | "onboarding" | "datos" | "plan" | "listo";

type CardSpec =
  | { kind: "companyForm"; cash?: number }
  | { kind: "payments"; rows: CalendarRow[]; drafts?: CalendarRowInput[]; today: string }
  | { kind: "calendar"; rows: CalendarRow[]; errors: RowError[] }
  | { kind: "mapping"; result: FlowUploadResult }
  | { kind: "analysis"; analysis: Analysis }
  | { kind: "summary"; plan: Plan; calendar?: boolean }
  | { kind: "ladder"; plan: Plan }
  | { kind: "projection"; plan: Plan }
  | { kind: "bonds"; planId: string }
  | { kind: "operations"; focusId?: string }
  | { kind: "guardianForm"; amount?: number; date: string }
  | { kind: "guardian"; result: GuardianResult; plan: Plan | null }
  | { kind: "lateForm"; delayDays?: number }
  | { kind: "preferences" }
  | { kind: "start" }
  | { kind: "scenario"; comparison: ScenarioComparison }
  | { kind: "compare"; comparison: PlanComparison }
  | { kind: "suggestions"; items: string[] };

interface Msg {
  id: number;
  role: "assistant" | "user";
  text: string;
  card?: CardSpec;
  tools?: ChatResponse["toolCalls"];
}

interface Chip {
  label: string;
  primary?: boolean;
  /** Va detrás de "Más opciones". */
  more?: boolean;
}

type ChipTone = "act" | "ask" | "warn" | "set";
/** Ícono y familia de color de cada botón (por etiqueta). */
const CHIP_STYLE: Record<string, [IconName, ChipTone]> = {
  "Conectar con IOL": ["plug", "act"],
  "Desconectar IOL": ["plug", "set"],
  "Ver la demo completa": ["play", "act"],
  "Usar la empresa de ejemplo": ["sparkle", "act"],
  "Empezar de cero": ["refresh", "set"],
  "Configurar mi empresa": ["building", "set"],
  "¿Cuánto pierde mi caja parada?": ["coins", "ask"],
  "¿Qué hacés vos?": ["help", "ask"],
  "Usar datos de ejemplo": ["sparkle", "act"],
  "Cargar pagos a mano": ["list", "set"],
  "Editar mis pagos": ["list", "set"],
  "Llevar los vencimientos a mi calendario": ["calendar", "ask"],
  "Subir calendario": ["upload", "set"],
  "Subir flujo de caja": ["upload", "set"],
  "Probar columnas con otros nombres": ["file", "set"],
  "Armar el plan": ["layers", "act"],
  "Ver el análisis": ["chart", "ask"],
  "Operaciones de hoy": ["play", "act"],
  "¿Cómo estoy?": ["shield", "ask"],
  "Tengo un pago imprevisto": ["alert", "warn"],
  "¿Y si me pagan tarde?": ["alert", "warn"],
  "Ver el recorrido": ["play", "ask"],
  "Detener el recorrido": ["x", "warn"],
  "Comparar planes": ["scale", "ask"],
  "¿Y si vendo menos?": ["sliders", "ask"],
  "Escalera de cauciones": ["stairs", "ask"],
  "¿Cuánto voy a ganar?": ["coins", "ask"],
  "Letras vs. caución": ["exchange", "ask"],
  "Explicame el plan": ["chat", "ask"],
  "Descargar el plan en PDF": ["file", "ask"],
  "Cambiar mis preferencias": ["sliders", "set"],
  "Cambiar mi política": ["sliders", "set"],
  "Recalcular plan": ["refresh", "set"],
  Cancelar: ["x", "set"],
};
const TONE_ICON: Record<ChipTone, string> = {
  act: "bg-emerald-100 text-emerald-700",
  ask: "bg-accent-soft text-accent",
  warn: "bg-amber-100 text-amber-700",
  set: "bg-canvas text-ink-muted",
};

/** Tarjetas que esperan que el usuario las complete: mientras sean el último mensaje, el chat queda en pausa. */
const INTERACTIVE: CardSpec["kind"][] = ["companyForm", "payments", "preferences", "compare", "guardianForm", "lateForm", "mapping"];

const TOOL_LABEL: Record<string, string> = {
  ver_saldo_iol: "consultó el saldo en IOL",
  ver_analisis: "consultó el análisis",
  ver_plan: "consultó el plan",
  ver_tasa_caucion: "consultó la tasa de caución",
  simular_imprevisto: "simuló el imprevisto",
  ver_alternativas_bonos: "consultó las letras",
  ver_operaciones: "consultó las operaciones",
};

let nextId = 1;

/** Panel que entra y sale de costado. `invisible` también se anima: el que sale se ve hasta el final. */
const PANEL = "absolute inset-0 flex flex-col transition-all duration-500 ease-in-out motion-reduce:transition-none";

/** Inputs de archivo ocultos: los botones los abren por id (sin leer refs durante el render). */
const CALENDAR_INPUT = "tesoreria-calendar-input";
const FLOW_INPUT = "tesoreria-flow-input";
const pickFile = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.click();

export function ChatApp({ startView = "chat" }: { startView?: View }) {
  const view = useView(startView);
  const [stage, setStage] = useState<Stage>("loading");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const gesturing = useCallback((kind: GestureKind) => setGesture((g) => ({ kind, id: (g?.id ?? 0) + 1 })), []);
  // Modo presentación: el recorrido automático corre mientras touring.current sea true.
  const [tourOn, setTourOn] = useState(false);
  const touring = useRef(false);
  const speaking = useRef<number | null>(null);
  const voice = useVoice();
  useEffect(() => hush, []); // al salir de la página, deja de hablar
  useEffect(() => {
    speaking.current = speakingId;
  }, [speakingId]);
  const [input, setInput] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [mapping, setMapping] = useState<FlowUploadResult | null>(null);
  const [iol, setIol] = useState<IolStatus | null>(null);
  const onboarding = useRef<Onboarding | null>(null);
  const plan = useRef<Plan | null>(null);
  const llmAvailable = useRef(true);
  const scroller = useRef<HTMLDivElement>(null);

  const scrollDown = useCallback(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const say = useCallback((text: string, card?: CardSpec, tools?: ChatResponse["toolCalls"]) => {
    const id = nextId++;
    setMsgs((m) => [...m, { id, role: "assistant", text, card, tools }]);
    setSpeakingId(id);
    speak(tr(text));
  }, []);

  const userSays = useCallback((text: string) => {
    hush();
    setMsgs((m) => [...m, { id: nextId++, role: "user", text }]);
  }, []);

  useEffect(scrollDown, [msgs, busy, scrollDown]);

  /** Ejecuta una acción mostrando al tesorero "pensando". */
  const work = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "IOL_UNAUTHORIZED") {
        setIol(await api.getIolStatus({ silent: true }).catch(() => null));
        say("Necesito que me conectes con tu cuenta de IOL (o la conexión venció). Tocá **Conectar con IOL**.");
        return;
      }
      say(tx`Uy, algo falló: ${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  }, [say]);

  // ─────────── Estado inicial ───────────

  const started = useRef(false);
  // Al cambiar de idioma la página se vuelve a montar: solo sigue la última.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (started.current) return; // en dev, StrictMode monta dos veces
    started.current = true;
    void (async () => {
      const [ob, cal, pl, st] = await Promise.all([
        api.getOnboarding({ silent: true }).catch(() => null),
        api.getCalendar({ silent: true }).catch(() => null),
        api.getPlan({ silent: true }).catch(() => null),
        api.getIolStatus({ silent: true }).catch(() => null),
        langReady,
      ]);
      if (!alive.current) return;
      onboarding.current = ob;
      plan.current = pl;
      setIol(st);
      gesturing("wave");

      // Vuelta del login de IOL (/api/iol/callback → /?iol=conectado o ?iol_error=...).
      const params = new URLSearchParams(window.location.search);
      if (params.has("iol") || params.has("iol_error")) {
        window.history.replaceState(null, "", window.location.pathname);
        const err = params.get("iol_error");
        if (err) say(tx`No pude conectarme con IOL: ${err}`);
        else if (st?.connected) {
          say(
            tx`¡Listo, estoy conectado con tu cuenta de IOL! Modo **${st.accessMode === "confirm" ? "Confirmar operaciones" : st.accessMode}**${st.balance ? tx` y ${formatArs(st.balance.t0)} disponibles hoy (T0)` : ""}.${st.accessMode !== "confirm" ? " Te recomiendo pasar la cuenta a *Confirmar operaciones*." : " Cada operación la vas a confirmar en IOL con un link de un solo uso."}`,
          );
        }
      }
      if (!ob) {
        setStage("onboarding");
        say(
          tx`¡Hola! Soy **TesorerIA**, tu tesorero con IA. Me ocupo de que la plata de tu empresa rinda en IOL **sin que nunca te falte efectivo para un pago**.\n\nYo propongo y te explico, las cuentas las hace el código y vos aprobás cada operación.${st && !st.mock && !st.connected ? "\n\nTambién necesito que me **conectes con tu cuenta de IOL**: es un login en la página oficial de IOL." : ""}`,
          { kind: "start" },
        );
      } else if (!cal || cal.rows.length === 0) {
        setStage("datos");
        say(tx`Hola de nuevo, **${ob.company.name}**. Me falta tu calendario de pagos para armar el plan.`);
      } else if (!pl) {
        setStage("plan");
        say(tx`Hola de nuevo, **${ob.company.name}**. Ya tengo tus datos: ¿miramos el análisis o armo el plan?`);
      } else {
        setStage("listo");
        say(
          tx`Hola, **${ob.company.name}**. Tenés **${pl.coveredDays} días de gastos cubiertos** y hay ${pl.operations.length} operaciones propuestas para hoy. ¿En qué te ayudo?`,
          { kind: "summary", plan: pl },
        );
      }
    })();
  }, [say, gesturing]);

  // ─────────── Acciones ───────────

  const needsIol = iol !== null && !iol.mock && !iol.connected;

  const connectIol = () => {
    userSays("Conectar con IOL");
    say("Te llevo al login oficial de IOL. Yo nunca veo tu contraseña: IOL me da un permiso que podés revocar cuando quieras.");
    setTimeout(() => window.location.assign(api.iolConnectUrl("/")), 1800);
  };

  const disconnectIol = () =>
    work(async () => {
      userSays("Desconectar IOL");
      await api.disconnectIol({ silent: true });
      const st = await api.getIolStatus({ silent: true }).catch(() => null);
      setIol(st);
      say(st?.connected ? "Borré la sesión de este navegador, pero sigo conectado con el token del servidor (IOL_MCP_TOKEN)." : "Listo, me desconecté de tu cuenta de IOL.");
    });

  const afterOnboarding = useCallback(
    (name: string, cushionDays: number, warnings: string[]) => {
      setStage("datos");
      say(
        tx`Listo, guardé **${name}** con un colchón de ${cushionDays} días de gasto.${warnings.length ? ` ${warnings.join(" ")}` : ""}\n\nAhora necesito tu **calendario de pagos**: subilo en Excel o CSV, o cargalo a mano. También podés escribirme, por ejemplo: *agregá alquiler, 2 millones, todos los 5*. El flujo de caja mensual es opcional, pero mejora el cálculo del gasto promedio.`,
      );
    },
    [say],
  );

  const saveExampleCompany = async () => {
    const defaults = await api.getOnboardingDefaults({ silent: true });
    const res = await api.saveOnboarding(
      {
        company: { name: "Distribuidora del Sur SRL", sector: "Distribución mayorista", declaredCash: 120_000_000 },
        policy: { ...defaults, cushionDays: 45, allowedInstruments: ["efectivo", "caucion", "fci_mm", "bono"] },
      },
      { silent: true },
    );
    onboarding.current = res;
    return res;
  };

  const useExampleCompany = () =>
    work(async () => {
      userSays("Usar la empresa de ejemplo");
      const res = await saveExampleCompany();
      afterOnboarding(res.company.name, res.policy.cushionDays, res.warnings ?? []);
    });

  /** Un clic: empresa de ejemplo + calendario + flujo + plan. Para quien llega por el link y quiere ver el resultado. */
  const fullDemo = (label = "Ver la demo completa") =>
    work(async () => {
      trackEvent("demo_completa");
      userSays(label);
      const ob = await saveExampleCompany();
      const cal = await api.loadSampleCalendar({ silent: true });
      const flow = await api.loadSampleFlow({ silent: true });
      if (!cal.saved) throw new Error("No se pudo cargar el calendario de ejemplo.");
      const p = await api.createPlan({ silent: true });
      announcePlan(
        p,
        tx`Cargué una empresa de ejemplo, **${ob.company.name}**, con ${formatArsCompact(ob.company.declaredCash)} en el banco, su calendario de pagos (${cal.rows.length} filas) y ${flow.rows?.length ?? 0} meses de flujo de caja. Con eso armé el plan:`,
        true,
      );
    });

  /** Espera a que el tesorero termine de "hablar" y deja `ms` para leer. Devuelve false si se frenó el recorrido. */
  const beat = async (ms: number): Promise<boolean> => {
    const sleep = (t: number) => new Promise((r) => setTimeout(r, t));
    await sleep(300);
    while (touring.current && speaking.current !== null) await sleep(150);
    await sleep(ms);
    return touring.current;
  };

  const stopTour = () => {
    touring.current = false;
    setTourOn(false);
  };

  /** "Ver el recorrido": el guion de la demo (3 minutos) en piloto automático, con pausas para leer. */
  const tour = async (label = "Ver el recorrido") => {
    if (touring.current) return;
    trackEvent("recorrido");
    touring.current = true;
    setTourOn(true);
    try {
      userSays(label);
      say("Te muestro TesorerIA en un par de minutos, con una PyME de ejemplo. Podés frenarlo cuando quieras con **Detener el recorrido**.");
      const steps: [() => Promise<unknown> | void, number][] = [
        [() => fullDemo("1 · Cargá una empresa con su calendario y su flujo de caja"), 6000],
        [() => ladder("2 · ¿Cómo cubrís cada pago?"), 5000],
        [() => projection("3 · ¿Cuánto rinde?"), 5000],
        [() => operations("4 · ¿Qué hago hoy?"), 5000],
        [() => guardianRun("5 · ¿Y si mañana tengo que pagar $5 M?", 5_000_000, nextWeekday(todayBA())), 5500],
        [() => lateRun("6 · ¿Y si un cliente me paga 15 días tarde?", 15), 5500],
      ];
      if (!(await beat(1500))) return;
      for (const [step, ms] of steps) {
        await step();
        if (!(await beat(ms))) return;
      }
      say(
        "Eso es TesorerIA: **la IA propone y explica, el código calcula y vos aprobás**. Ahora probá vos, por ejemplo:",
        { kind: "suggestions", items: suggestionsFor("listo") },
      );
    } finally {
      stopTour();
    }
  };

  /** Borra el estado de este navegador y vuelve al saludo inicial. */
  const startOver = (label = "Empezar de cero") =>
    work(async () => {
      trackEvent("empezar_de_cero");
      await api.resetSession({ silent: true });
      onboarding.current = null;
      plan.current = null;
      setMapping(null);
      setMsgs([]);
      setStage("onboarding");
      userSays(label);
      say("Listo, borré todo y empezamos de cero. Podés ver **la demo completa** con una empresa de ejemplo o configurar la tuya.");
    });

  const configure = (label: string) => {
    userSays(label);
    say("Contame un poco de tu empresa. Son dos datos y una decisión:", { kind: "companyForm" });
  };

  const openCalculator = () => {
    hush();
    gesturing("serious"); // la plata quieta no le hace gracia
    showView("calculator");
  };

  /** De la calculadora al chat, con el saldo ya cargado. */
  const continueWithCash = (cash: number) => {
    showView("chat");
    gesturing("wave");
    if (!onboarding.current) setStage("onboarding");
    say(
      onboarding.current
        ? tx`En la calculadora pusiste **${formatArs(cash)}** en la cuenta. Si querés usar ese saldo, revisá los datos y guardalos. Si no, tocá **Cancelar**.`
        : tx`Vi en la calculadora que tu empresa tiene **${formatArs(cash)}** en la cuenta. Armemos un plan para que rindan **sin que te falte plata para ningún pago**.\n\nYa te cargué el saldo; completá el resto:`,
      { kind: "companyForm", cash },
    );
  };

  const whatDoYouDo = () => {
    userSays("¿Qué hacés vos?");
    say(
      "Armo un plan en **tres capas**:\n\n- **Liquidez:** un colchón para el día a día, en un FCI money market.\n- **Reserva:** una escalera de cauciones que vencen siempre antes de cada pago.\n- **Excedente:** lo que no necesitás en 90 días, invertido.\n\nDespués te preparo las operaciones en IOL (vos las confirmás con el link de IOL) y, si aparece un pago imprevisto, te digo de dónde sacar la plata sin romper ninguna caución.",
    );
  };

  const showCalendar = (rows: CalendarRow[], errors: RowError[], saved: boolean, extra = "", manual = false) => {
    if (!saved) {
      say(tx`El calendario tiene ${errors.length} error(es) y no lo guardé. Corregí las filas marcadas y subilo de nuevo.`, { kind: "calendar", rows, errors });
      return;
    }
    const egresos = rows.filter((r) => r.tipo === "egreso").length;
    setStage("plan");
    const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    say(tx`${manual ? "Guardé tu calendario" : "Leí tu calendario"}: **${count(egresos, "pago", "pagos")}** y **${count(rows.length - egresos, "cobranza", "cobranzas")}**.${extra}`, { kind: "calendar", rows, errors });
  };

  /** Carga a mano: con un pago leído del chat muestra solo ese; sin nada, la lista completa. */
  const editPayments = (label: string, draft?: CalendarRowInput) =>
    work(async () => {
      if (!onboarding.current) return configure(label);
      userSays(label);
      const rows = (await api.getCalendar({ silent: true }))?.rows ?? [];
      const understood = draft && (draft.concepto || draft.monto || draft.fecha);
      const missing = understood ? [!draft.concepto && "el concepto", !draft.monto && "el monto", !draft.fecha && "la fecha"].filter(Boolean) : [];
      say(
        understood
          ? missing.length
            ? tx`Anoté lo que entendí. Me falta **${missing.join(" y ")}**: completalo y guardá.`
            : "Esto es lo que entendí. Revisalo y guardá; hasta ahí no cambio nada."
          : draft
            ? "Contame el pago o la cobranza y guardalo:"
            : rows.length
            ? "Estos son tus pagos y cobranzas. Cambiá lo que quieras y guardá."
            : "Cargá tus pagos y cobranzas. Con los más grandes ya alcanza para empezar: sueldos, proveedores, alquiler, impuestos.",
        { kind: "payments", rows, drafts: draft ? [draft] : undefined, today: todayBA() },
      );
    });

  const paymentsSaved = (rows: CalendarRow[]) => {
    trackEvent("pagos_a_mano");
    if (!plan.current) {
      showCalendar(rows, [], true, rows.length < 4 ? " Podés sumar otro escribiéndome o armar el plan." : "", true);
      return;
    }
    void work(async () => announcePlan(await api.createPlan({ silent: true }), "Guardé los cambios y recalculé el plan:", true));
  };

  const downloadIcs = (label = "Llevar los vencimientos a mi calendario") =>
    work(async () => {
      userSays(label);
      if (!(await needPlan())) return;
      trackEvent("calendario_ics");
      window.location.assign(api.planIcsUrl);
      say(
        "Te bajé **vencimientos-tesoreria.ics** con tus pagos y los vencimientos de las cauciones del plan. Abrilo en el teléfono o en Outlook; en Google Calendar, desde la compu: **Configuración → Importar y exportar**.\n\nEs una foto del plan de hoy: si cambian tus pagos, bajalo de nuevo.",
      );
    });

  const handleFlow = (res: FlowUploadResult) => {
    if (res.status === "needs_mapping" && res.proposal) {
      say("Tu flujo de caja tiene columnas con otros nombres. Te propongo cómo leerlas; revisalo y confirmá.", { kind: "mapping", result: res });
      setMapping(res);
      return;
    }
    if (res.saved) say(tx`Leí tu flujo de caja: **${res.rows?.length ?? 0} meses**. Con eso calculo mejor el gasto promedio.`);
    else say(tx`No pude leer el flujo de caja: ${res.errors.map((e) => e.message).join(" ")}`);
  };

  const useSampleData = () =>
    work(async () => {
      userSays("Usar datos de ejemplo");
      const cal = await api.loadSampleCalendar({ silent: true });
      const flow = await api.loadSampleFlow({ silent: true });
      showCalendar(cal.rows, cal.errors, cal.saved, flow.saved ? tx` También cargué el flujo de caja de los últimos ${flow.rows?.length ?? 0} meses.` : "");
    });

  const uploadCalendar = (file: File) =>
    work(async () => {
      userSays(tx`Subí ${file.name}`);
      const res = await api.uploadCalendar(file, { silent: true });
      showCalendar(res.rows, res.errors, res.saved);
    });

  const uploadFlow = (file: File) =>
    work(async () => {
      userSays(tx`Subí ${file.name}`);
      handleFlow(await api.uploadFlow(file, { silent: true }));
    });

  const weirdColumns = () =>
    work(async () => {
      userSays("Probar un flujo con columnas con otros nombres");
      const res = await fetch("/api/samples/flujo-columnas-raras.xlsx");
      if (!res.ok) throw new Error("No se pudo descargar el ejemplo.");
      handleFlow(await api.uploadFlow(new File([await res.blob()], "flujo-columnas-raras.xlsx"), { silent: true }));
    });

  const showAnalysis = (label = "Ver el análisis") =>
    work(async () => {
      userSays(label);
      const a = await api.getAnalysis({ silent: true });
      const big = a.bigOutflows
        .slice(0, 4)
        .map((e) => `${tr(e.concept)} (${formatDateShort(e.businessDate)})`)
        .join(", ");
      const alert = a.shortfalls.length
        ? tx`\n\n**Ojo: te falta plata el ${formatDate(a.shortfalls[0].date)}.**`
        : "\n\nNo te falta plata ningún día, pero hay mucha plata parada que podría rendir.";
      say(
        tx`A ${a.horizonDays} días entran **${formatArsCompact(a.totals.inflows)}** y salen **${formatArsCompact(a.totals.outflows)}**. El peor día es el ${formatDate(a.minBalance.date)}, con ${formatArsCompact(a.minBalance.amount)}. Los pagos grandes: ${big}.${alert}`,
        { kind: "analysis", analysis: a },
      );
    });

  const announcePlan = (p: Plan, intro: string, calendar = false) => {
    if (plan.current?.id !== p.id) trackEvent("plan_armado");
    plan.current = p;
    setStage("listo");
    const cauciones = p.ladder.filter((s) => s.layer === "reserva").length;
    say(
      tx`${intro} **${p.coveredDays} días de gastos cubiertos.**\n\n- **Liquidez:** ${formatArsCompact(p.layers.liquidez)} de colchón.\n- **Reserva:** ${formatArsCompact(p.layers.reserva)} en ${cauciones} cauciones que vencen antes de cada pago.\n- **Excedente:** ${formatArsCompact(p.layers.excedente)} que no necesitás en 90 días.\n\nHoy hay **${p.operations.length} operaciones** para ejecutar.`,
      { kind: "summary", plan: p, calendar },
    );
  };

  /** "Armar el plan": primero las preferencias (qué instrumentos y sectores), después la comparación de los 2 planes. */
  const askPreferences = (label = "Armar el plan") => {
    userSays(label);
    say("Antes de armarlo, contame con qué te sentís cómodo. Tocá la **i** de cada uno si tenés dudas.", { kind: "preferences" });
  };

  const compare = (label?: string) =>
    work(async () => {
      if (label) userSays(label);
      const c = await api.getComparison({ silent: true });
      const h = c.horizonMonths ?? 12;
      const hLabel = h === 24 ? "2 años" : h === 12 ? "1 año" : tx`${h} meses`;
      const lines = c.options.map((o) => {
        const p12 = o.projection.find((x) => x.months === h) ?? o.projection[o.projection.length - 1];
        return tx`- **${o.label}** (riesgo ${o.risk}): ${formatArsCompact(p12.base)} en ${hLabel} (entre ${formatArsCompact(p12.pessimistic)} y ${formatArsCompact(p12.optimistic)}).`;
      });
      say(
        tx`Con tus ${formatArsCompact(c.principal)} te armé ${c.options.length === 1 ? "este plan" : tx`${c.options.length} planes`}, siempre con los pagos cubiertos:\n\n${lines.join("\n")}\n\nSi la dejás quieta en la cuenta, no rinde nada. Vos elegís.`,
        { kind: "compare", comparison: c },
      );
    });

  /** "¿Y si vendo 20 % menos?": compara con hoy. Los supuestos se mueven en la tarjeta; no cambia el plan. */
  const scenario = (label = "¿Y si vendo menos?", asked: Partial<ScenarioChange> = {}) =>
    work(async () => {
      userSays(label);
      if (!(await needPlan())) return;
      const cushionDays = onboarding.current?.policy.cushionDays ?? 45;
      const change = { sales: Object.keys(asked).length ? 0 : -20, spend: 0, cushionDays, ...asked };
      const c = await api.getScenario(change, { silent: true });
      trackEvent("escenario");
      if (c.scenario.shortfall) gesturing("serious");
      const what = [
        change.sales && tx`con ventas ${Math.abs(change.sales)} % ${change.sales < 0 ? "más bajas" : "más altas"}`,
        change.spend && tx`con gastos ${Math.abs(change.spend)} % ${change.spend < 0 ? "más bajos" : "más altos"}`,
        change.cushionDays !== cushionDays && tx`con ${change.cushionDays} días de colchón`,
      ].filter(Boolean).join(", ");
      const lead = what ? tx`Recalculé todo ${what}. ` : "";
      say(
        tx`${lead}${c.scenario.shortfall ? tx`**Te faltaría plata desde el ${formatDate(c.scenario.shortfall.date)}.**` : tx`**Aguantás los 90 días**, con ${c.scenario.coveredDays} días de gastos cubiertos (hoy son ${c.current.coveredDays}).`} Mové los controles para probar otra cosa: tu plan no cambia.`,
        { kind: "scenario", comparison: c },
      );
    });

  const choosePlan = (profile: PlanProfile, label: string) =>
    work(async () => {
      userSays(tx`Usar el plan ${label}`);
      const ob = onboarding.current ?? (await api.getOnboarding({ silent: true }));
      if (ob) {
        const saved = await api.saveOnboarding({ company: ob.company, policy: { ...ob.policy, profile } }, { silent: true });
        onboarding.current = { company: saved.company, policy: saved.policy, completedAt: new Date().toISOString() };
      }
      announcePlan(await api.createPlan({ silent: true }), tx`Listo, armé el plan **${label}**:`);
    });

  const buildPlan = (label = "Armar el plan") =>
    work(async () => {
      userSays(label);
      announcePlan(await api.createPlan({ silent: true }), label === "Armar el plan" ? "Armé tu plan:" : "Recalculé el plan:");
    });

  const needPlan = async (): Promise<Plan | null> => {
    const p = plan.current ?? (await api.getPlan({ silent: true }).catch(() => null));
    plan.current = p;
    if (!p) say("Para eso primero necesito armar el plan.");
    return p;
  };

  const summary = (label = "¿Cómo estoy?") =>
    work(async () => {
      userSays(label);
      const p = await needPlan();
      if (p) announcePlan(p, "Hoy estás así:", true);
    });

  const ladder = (label = "Escalera de cauciones") =>
    work(async () => {
      userSays(label);
      const p = await needPlan();
      if (p) say("Esta es la escalera. Cada caución vence **al menos un día hábil antes** del pago que cubre; pasá el mouse para ver cuáles.", { kind: "ladder", plan: p });
    });

  const operations = (label = "Operaciones de hoy", focusId?: string) => {
    userSays(label);
    say(
      focusId
        ? "Acá está el rescate. Tocá **Preparar**, confirmalo con el link de IOL y después **Verificar estado**."
        : "Estas son las operaciones de hoy. Nada se ejecuta sin tu clic y sin tu confirmación en IOL.",
      { kind: "operations", focusId },
    );
  };

  const onOperationChange = (op: ProposedOperation) => {
    const what = op.kind === "caucion" ? tx`la caución a ${op.days} días` : op.kind === "fci_subscription" ? "la suscripción al FCI" : op.kind === "stock_buy" ? tx`la compra de ${op.asset}` : "el rescate del FCI";
    if (op.status === "awaiting_confirmation") say(tx`IOL validó ${what} y generó un link de un solo uso. Tocá **Confirmar en IOL** y después **Verificar estado**.`);
    else if (op.status === "executed") {
      trackEvent("operacion_ejecutada");
      gesturing("celebrate");
      say(tx`¡Listo! IOL confirmó ${what}${op.amount ? tx` por ${formatArs(op.amount)}` : ""}: **ejecutada**.`);
    }
    else if (op.status === "rejected") say(tx`IOL rechazó ${what}. Revisá el detalle en la tarjeta.`);
  };

  const guardianAsk = (label = "Tengo un pago imprevisto", amount?: number, date?: string) => {
    userSays(label);
    gesturing("serious");
    say("Contame el pago y me fijo si alcanza, día por día:", { kind: "guardianForm", amount, date: date ?? nextWeekday(todayBA()) });
  };

  const guardianResult = (r: GuardianResult, req: { amount: number; date: string }) => {
    trackEvent("imprevisto");
    if (!r.covered) gesturing("serious");
    const rescue = r.actions.find((a) => a.operationId);
    say(
      tx`${r.covered ? "**Te alcanza.**" : r.shortfall <= 0 ? "**No llega a tiempo.**" : tx`**No te alcanza: faltan ${formatArs(r.shortfall)}.**`} ${r.message}${rescue ? tx` La plata llega el ${formatDate(rescue.availableOn)}, a tiempo para el pago del ${formatDate(req.date)}.` : ""}`,
      { kind: "guardian", result: r, plan: plan.current },
    );
  };

  const lateAsk = (label = "¿Y si me pagan tarde?", delayDays?: number) => {
    userSays(label);
    gesturing("serious");
    say("Elegí qué cobranza se atrasa y cuántos días. Me fijo día por día si la caja aguanta hasta que entre:", { kind: "lateForm", delayDays });
  };

  const lateResult = (r: LateCollectionResult) => {
    trackEvent("imprevisto");
    if (!r.covered) gesturing("serious");
    say(`${r.covered ? "**Aguantás.**" : r.shortfall <= 0 ? "**No llega a tiempo.**" : tx`**No aguantás: faltan ${formatArs(r.shortfall)}.**`} ${r.message}`, { kind: "guardian", result: r, plan: plan.current });
  };

  const lateRun = (label: string, delayDays: number) =>
    work(async () => {
      userSays(label);
      if (!(await needPlan())) return;
      gesturing("serious");
      lateResult(await api.runLateCollection({ delayDays }, { silent: true }));
    });

  const guardianRun = (label: string, amount: number, date: string) =>
    work(async () => {
      userSays(label);
      if (!(await needPlan())) return;
      gesturing("serious");
      guardianResult(await api.runGuardian({ amount, date, concept: label }, { silent: true }), { amount, date });
    });

  const projection = (label = "¿Cuánto voy a ganar?") =>
    work(async () => {
      userSays(label);
      const p = await needPlan();
      if (!p) return;
      const y = p.projection.find((x) => x.months === 12) ?? p.projection[p.projection.length - 1];
      say(
        tx`A ${y.months} meses estimo un rendimiento de entre **${formatArsCompact(y.pessimistic)} y ${formatArsCompact(y.optimistic)}** (base ${formatArsCompact(y.base)}). Es una *estimación, no garantía*: las tasas cambian.`,
        { kind: "projection", plan: p },
      );
    });

  const bonds = (label = "Letras vs. caución") =>
    work(async () => {
      userSays(label);
      const p = await needPlan();
      if (p) say("Comparé cada caución del plan con letras del Tesoro que vencen a tiempo. **Solo es una simulación**: los bonos se compran desde IOL.", { kind: "bonds", planId: p.id });
    });

  const explain = (label = "Explicame el plan") =>
    work(async () => {
      userSays(label);
      const p = await needPlan();
      if (!p) return;
      const r = await api.explainPlan(p.id, { silent: true });
      say(r.explanation);
    });

  const runIntent = async (text: string, intent: Intent) => {
    switch (intent.kind) {
      case "guardian":
        if (intent.amount) return guardianRun(text, intent.amount, intent.date ?? nextWeekday(todayBA()));
        return guardianAsk(text, undefined, intent.date);
      case "tour":
        return tour(text);
      case "pdf":
        userSays(text);
        if (!plan.current) return say("Para exportar primero necesito armar el plan.");
        trackEvent("pdf");
        window.open("/informe?print=1", "_blank", "noopener");
        return say("Te abrí el informe del plan en otra pestaña: elegí **Guardar como PDF** en el diálogo de impresión.");
      case "ics":
        return downloadIcs(text);
      case "payments":
        return editPayments(text, intent.draft);
      case "late":
        return intent.delayDays ? lateRun(text, intent.delayDays) : lateAsk(text);
      case "summary":
        return summary(text);
      case "ladder":
        return ladder(text);
      case "operations":
        return operations(text);
      case "bonds":
        return bonds(text);
      case "projection":
        return projection(text);
      case "explain":
        return explain(text);
      case "analysis":
        return showAnalysis(text);
      case "policy":
        return configure(text);
      case "demo":
        return fullDemo(text);
      case "reset":
        return startOver(text);
      case "scenario":
        return scenario(text, intent.change);
      case "help":
        userSays(text);
        return say(
          stage === "listo"
            ? "Puedo mostrarte cómo estás, la escalera de cauciones, las operaciones de hoy, cuánto vas a ganar o qué pasa con un pago imprevisto. Probá con alguna de estas:"
            : "Soy tu tesorero: armo un plan para que la plata de tu empresa rinda sin que falte para ningún pago. La forma más rápida de verlo:",
          { kind: "suggestions", items: suggestionsFor() },
        );
      default:
        userSays(text);
        return say(
          stage === "listo"
            ? "Esa no la entendí. En esta demo entiendo preguntas como estas (tocá una):"
            : "Esa no la entendí. Para arrancar, probá con alguna de estas:",
          { kind: "suggestions", items: suggestionsFor() },
        );
    }
  };

  const suggestionsFor = (s: Stage = stage): string[] =>
    s === "listo"
      ? ["¿Cómo estoy?", "¿Y si el lunes tengo que pagar $5 M?", "¿Y si el cliente me paga 15 días tarde?", "¿Y si vendo 20 % menos?", "¿Cuánto voy a ganar?", "Mostrame la escalera de cauciones", "Explicame el plan"]
      : ["Ver la demo completa", "Configurar mi empresa"];

  const ask = (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    if (touring.current) stopTour(); // si el usuario escribe, toma el control
    setInput("");
    const today = todayBA();
    const intent = detectIntent(t, today);
    // Un imprevisto con monto se resuelve con el guardián (crea el rescate ejecutable), con o sin LLM.
    if ((intent.kind === "guardian" && intent.amount) || ["late", "payments", "ics", "scenario"].includes(intent.kind) || !llmAvailable.current || stage !== "listo") {
      void runIntent(t, intent);
      return;
    }
    void work(async () => {
      userSays(t);
      const history: ChatMessage[] = [...msgs, { id: 0, role: "user" as const, text: t }]
        .filter((m) => m.text)
        .map((m) => ({ role: m.role, content: m.text }));
      // La API pide que el historial arranque con el usuario.
      while (history.length && history[0].role !== "user") history.shift();
      try {
        const res = await api.chat(history, { silent: true });
        say(res.reply, undefined, res.toolCalls);
      } catch (err) {
        if (err instanceof ApiClientError && err.code === "MISSING_DATA") {
          llmAvailable.current = false;
          setMsgs((m) => m.slice(0, -1)); // runIntent vuelve a mostrar el mensaje del usuario
          await runIntent(t, intent);
          return;
        }
        throw err;
      }
    });
  };

  // ─────────── Botones según la etapa ───────────

  /** Qué hace cada botón (se busca por etiqueta recién al hacer clic). */
  const chipActions: Record<string, () => void | Promise<void>> = {
    "Conectar con IOL": connectIol,
    "Desconectar IOL": disconnectIol,
    "Ver la demo completa": () => fullDemo(),
    "Ver el recorrido": () => tour(),
    "Detener el recorrido": () => {
      stopTour();
      say("Listo, frené el recorrido. Seguí vos desde acá.");
    },
    "Usar la empresa de ejemplo": useExampleCompany,
    "Configurar mi empresa": () => configure("Configurar mi empresa"),
    "¿Qué hacés vos?": whatDoYouDo,
    "¿Cuánto pierde mi caja parada?": () => openCalculator(),
    "Usar datos de ejemplo": useSampleData,
    "Cargar pagos a mano": () => editPayments("Cargar pagos a mano"),
    "Editar mis pagos": () => editPayments("Editar mis pagos"),
    "Llevar los vencimientos a mi calendario": () => downloadIcs(),
    "Subir calendario": () => pickFile(CALENDAR_INPUT),
    "Subir flujo de caja": () => pickFile(FLOW_INPUT),
    "Probar columnas con otros nombres": weirdColumns,
    "Empezar de cero": () => startOver(),
    "Armar el plan": () => askPreferences(),
    "Ver el análisis": () => showAnalysis(),
    "Operaciones de hoy": () => operations(),
    "¿Cómo estoy?": () => summary(),
    "Tengo un pago imprevisto": () => guardianAsk(),
    "¿Y si me pagan tarde?": () => lateAsk(),
    "Comparar planes": () => compare("Comparar planes"),
    "¿Y si vendo menos?": () => scenario(),
    "Escalera de cauciones": () => ladder(),
    "¿Cuánto voy a ganar?": () => projection(),
    "Letras vs. caución": () => bonds(),
    "Explicame el plan": () => explain(),
    "Descargar el plan en PDF": () => {
      trackEvent("pdf");
      window.open("/informe?print=1", "_blank", "noopener");
    },
    "Cambiar mis preferencias": () => askPreferences("Cambiar mis preferencias"),
    "Cambiar mi política": () => configure("Cambiar mi política"),
    "Recalcular plan": () => buildPlan("Recalcular plan"),
    Cancelar: () => {
      userSays("Cancelar");
      say("Listo, lo dejamos ahí. ¿Qué querés hacer?");
    },
  };
  const runChip = (label: string) => void chipActions[label]?.();

  const iolChips: Chip[] = needsIol
    ? [{ label: "Conectar con IOL", primary: true }]
    : iol?.auth === "oauth"
      ? [{ label: "Desconectar IOL", more: true }]
      : [];

  const stageChips: Chip[] =
    stage === "onboarding"
      ? [
          { label: "Ver el recorrido", primary: true },
          { label: "Ver la demo completa", more: true },
          { label: "Usar la empresa de ejemplo", more: true },
          { label: "Configurar mi empresa", more: true },
          { label: "¿Cuánto pierde mi caja parada?", more: true },
          { label: "¿Qué hacés vos?", more: true },
        ]
      : stage === "datos"
        ? [
            { label: "Usar datos de ejemplo", primary: true },
            { label: "Cargar pagos a mano" },
            { label: "Subir calendario" },
            { label: "Subir flujo de caja", more: true },
            { label: "Probar columnas con otros nombres", more: true },
            { label: "Empezar de cero", more: true },
          ]
        : stage === "plan"
          ? [
              { label: "Armar el plan", primary: true },
              { label: "Ver el análisis" },
              { label: "Editar mis pagos" },
              { label: "Subir flujo de caja", more: true },
              { label: "Probar columnas con otros nombres", more: true },
              { label: "Empezar de cero", more: true },
            ]
          : stage === "listo"
            ? [
                { label: "Operaciones de hoy", primary: true },
                { label: "¿Cómo estoy?" },
                { label: "Tengo un pago imprevisto" },
                { label: "¿Y si me pagan tarde?" },
                { label: "¿Y si vendo menos?" },
                { label: "Comparar planes", more: true },
                { label: "Escalera de cauciones", more: true },
                { label: "¿Cuánto voy a ganar?", more: true },
                { label: "Letras vs. caución", more: true },
                { label: "Explicame el plan", more: true },
                { label: "Editar mis pagos", more: true },
                { label: "Llevar los vencimientos a mi calendario", more: true },
                { label: "Descargar el plan en PDF", more: true },
                { label: "Ver el recorrido", more: true },
                { label: "Ver el análisis", more: true },
                { label: "Cambiar mis preferencias", more: true },
                { label: "Cambiar mi política", more: true },
                { label: "Recalcular plan", more: true },
                { label: "Empezar de cero", more: true },
              ]
            : [];

  const chips: Chip[] = needsIol
    ? [...iolChips, ...stageChips.map((c) => ({ ...c, primary: false }))]
    : [...stageChips, ...iolChips];

  const last = msgs[msgs.length - 1];
  const awaiting = !busy && last?.role === "assistant" && !!last.card && INTERACTIVE.includes(last.card.kind);
  const visibleChips: Chip[] = tourOn
    ? [{ label: "Detener el recorrido", primary: true }]
    : awaiting
      ? [{ label: "Cancelar" }]
      : chips.filter((c) => showMore || !c.more);
  const hiddenCount = awaiting || tourOn ? 0 : chips.filter((c) => c.more).length;

  const mood: AvatarMood = busy ? "thinking" : speakingId !== null ? "talking" : "idle";

  const renderCard = (card: CardSpec): ReactNode => {
    switch (card.kind) {
      case "preferences":
        return <PreferencesCard onDone={() => compare()} />;
      case "start":
        return <StartCards busy={busy} onDemo={() => void fullDemo("Ver la demo")} onOwnData={() => configure("Probar con mis datos")} />;
      case "scenario":
        return <ScenarioCard initial={card.comparison} />;
      case "compare":
        return <CompareCard c={card.comparison} onChoose={(p) => choosePlan(p, card.comparison.options.find((o) => o.profile === p)?.label ?? p)} />;
      case "companyForm":
        return (
          <CompanyFormCard
            initialCash={card.cash}
            onSaved={(c, p, w) => {
              const first = !onboarding.current;
              onboarding.current = { company: c, policy: p, completedAt: new Date().toISOString() };
              if (first || stage === "onboarding") afterOnboarding(c.name, p.cushionDays, w);
              else say(tx`Guardé la política (${p.cushionDays} días de colchón, tope ${formatArs(p.maxPerOperation)}). Tocá **Recalcular plan** para aplicarla.`);
            }}
          />
        );
      case "payments":
        return (
          <ChatCard title={tr(card.drafts ? "Nuevo pago" : "Pagos y cobranzas")}>
            <PaymentsEditor rows={card.rows} drafts={card.drafts} today={card.today} onSaved={paymentsSaved} />
          </ChatCard>
        );
      case "calendar":
        return <CalendarCard rows={card.rows} errors={card.errors} />;
      case "mapping":
        return (
          <ChatCard>
            <Button variant="secondary" size="sm" onClick={() => setMapping(card.result)}>
              {tr("Revisar el mapeo de columnas")}
            </Button>
          </ChatCard>
        );
      case "analysis":
        return <AnalysisCard a={card.analysis} />;
      case "summary":
        return (
          <>
            <SummaryCard plan={card.plan} />
            {card.calendar && <CashCalendar plan={card.plan} />}
          </>
        );
      case "ladder":
        return <LadderCard plan={card.plan} />;
      case "projection":
        return <ProjectionChatCard plan={card.plan} />;
      case "bonds":
        return <BondsSection planId={card.planId} />;
      case "operations":
        return <OperationsPanel compact focusId={card.focusId} onChange={onOperationChange} />;
      case "guardianForm":
        return <GuardianFormCard initial={{ amount: card.amount, date: card.date }} onResult={guardianResult} />;
      case "suggestions":
        return (
          <div className="flex flex-wrap gap-2">
            {card.items.map((q) => (
              <button
                key={q}
                type="button"
                disabled={busy}
                onClick={() => ask(q)}
                className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-ink shadow-sm transition hover:-translate-y-px hover:border-silver hover:shadow disabled:opacity-50"
              >
                {tr(q)}
              </button>
            ))}
          </div>
        );
      case "lateForm":
        return <LateFormCard delayDays={card.delayDays} onResult={lateResult} />;
      case "guardian":
        return <GuardianCard result={card.result} plan={card.plan} onPrepare={(id) => operations("Preparar rescate", id)} />;
    }
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    ask(input);
  }

  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      {/* Tesorero */}
      <aside className="relative flex shrink-0 flex-col overflow-hidden bg-gradient-to-b from-(--c-side-from) to-(--c-side-to) lg:h-full lg:w-[400px]">
        <div className="premium-hairline pointer-events-none absolute inset-y-0 right-0 hidden w-px lg:block [background:linear-gradient(180deg,transparent,var(--c-silver)_30%,var(--c-silver-light)_50%,var(--c-silver)_70%,transparent)]" />
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <Brand compact />
          <DisplayControls className="lg:hidden" />
          <IolStatusPill />
          <button
            type="button"
            onClick={view === "chat" ? openCalculator : () => showView("chat")}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/80 lg:hidden"
          >
            <Icon name={view === "chat" ? "calculator" : "chat"} className="size-3.5" />
            {tr(view === "chat" ? "Calculadora" : "Volver al chat")}
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center lg:flex-col">
          <div className="pointer-events-none absolute -bottom-24 left-1/2 size-[420px] -translate-x-1/2 rounded-full bg-silver/10 blur-3xl" />
          <TreasurerAvatar mood={mood} gesture={gesture} className="h-28 w-28 [mask-image:linear-gradient(to_bottom,black_88%,transparent)] sm:h-56 sm:w-56 lg:h-[440px] lg:w-full" />
          <div className="pr-5 text-white lg:pr-0 lg:pb-6 lg:text-center">
            <span className="hidden sm:block">
              <TesorerIALogo className="text-2xl" />
            </span>
            <p className="mt-1 text-xs tracking-wide text-silver">{tr("Tu tesorero con IA")}</p>
            <div className="premium-hairline mx-auto my-1.5 hidden h-px w-24 lg:block" />
            <p className="flex items-center gap-1.5 text-sm text-white/70 lg:justify-center">
              <span className={cn("size-2 rounded-full", mood === "idle" ? "bg-emerald-400" : "animate-pulse bg-amber-300")} />
              {tr(mood === "thinking" ? "Calculando…" : mood === "talking" ? "Hablando…" : "Disponible")}
            </p>
            {voice.supported && (
              <button
                type="button"
                aria-pressed={voice.on}
                onClick={() => {
                  setVoice(!voice.on);
                  if (!voice.on && last?.role === "assistant") speak(tr(last.text));
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80 transition hover:text-white"
              >
                <Icon name={voice.on ? "sound" : "mute"} className="size-3.5" />
                {tr(voice.on ? "Voz prendida" : "Activar voz")}
              </button>
            )}
          </div>
        </div>
        <div className="hidden justify-between gap-3 px-5 pb-5 text-xs text-white/60 lg:flex">
          <Link href="/plan" className="font-medium text-white/80 underline-offset-2 hover:underline">
            {tr("Ver el panel completo →")}
          </Link>
          <button type="button" onClick={view === "chat" ? openCalculator : () => showView("chat")} className="font-medium text-white/80 underline-offset-2 hover:underline">
            {tr(view === "chat" ? "Calculadora de caja parada" : "← Volver al chat")}
          </button>
        </div>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {iol?.mock && <DemoBanner />}
        <div className="hidden items-center justify-between gap-3 border-b border-line px-6 py-2 lg:flex">
          <div role="group" aria-label={tr("Vista")} className="relative grid grid-cols-2 rounded-full border border-line bg-surface p-0.5 text-sm font-medium">
            <span aria-hidden className={cn("absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-brand transition-transform duration-500 ease-in-out motion-reduce:transition-none", view === "calculator" && "translate-x-full")} />
            {(["chat", "calculator"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={v === "chat" ? () => showView("chat") : openCalculator}
                className={cn("relative flex h-7 items-center justify-center gap-1.5 rounded-full px-4 transition-colors duration-300", view === v ? "text-on-brand" : "text-ink-muted hover:text-ink")}
              >
                <Icon name={v === "chat" ? "chat" : "calculator"} className="size-4" />
                {tr(v === "chat" ? "Chat" : "Calculadora")}
              </button>
            ))}
          </div>
          <DisplayControls tone="surface" />
        </div>

        {/* Chat y calculadora ocupan el mismo lugar: una entra mientras la otra sale. */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <section inert={view !== "chat"} aria-label={tr("Chat")} className={cn(PANEL, view !== "chat" && "invisible -translate-x-full opacity-0")}>
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6">
              {stage === "loading" && (
                <div className="flex items-center gap-2 text-sm text-ink-muted">
                  <Spinner /> {tr("Conectando…")}
                </div>
              )}
              {msgs.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex justify-end">
                    <p className="max-w-[80%] rounded-2xl rounded-br-md bg-bubble px-4 py-2.5 text-sm text-white shadow-sm ring-1 ring-silver/30">{tr(m.text)}</p>
                  </div>
                ) : (
                  <AssistantBubble
                    key={m.id}
                    msg={m}
                    animate={m.id === speakingId}
                    onTick={scrollDown}
                    onDone={() => setSpeakingId((s) => (s === m.id ? null : s))}
                    card={m.card ? renderCard(m.card) : null}
                  />
                ),
              )}
              {busy && (
                <div className="flex items-center gap-2 text-sm text-ink-muted">
                  <Spinner /> {tr("TesorerIA está calculando…")}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-line bg-surface/80 backdrop-blur">
            <div className="mx-auto max-w-3xl px-4 pt-3 pb-2 sm:px-6">
              {visibleChips.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {visibleChips.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setShowMore(false);
                        runChip(c.label);
                      }}
                      className={cn(
                        "group flex items-center gap-2 rounded-full py-1 pr-3.5 pl-1 text-sm font-medium shadow-sm transition disabled:opacity-50",
                        c.primary
                          ? "bg-brand text-on-brand ring-1 ring-silver/40 hover:bg-brand-hover"
                          : "border border-line bg-surface text-ink hover:-translate-y-px hover:border-silver hover:shadow",
                      )}
                    >
                      {(() => {
                        const [icon, tone] = CHIP_STYLE[c.label] ?? (["sparkle", "ask"] as [IconName, ChipTone]);
                        return (
                          <span className={cn("flex size-6 items-center justify-center rounded-full", c.primary ? "bg-on-brand/15 text-on-brand-accent" : TONE_ICON[tone])}>
                            <Icon name={icon} className="size-3.5" />
                          </span>
                        );
                      })()}
                      {tr(c.label)}
                    </button>
                  ))}
                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowMore(!showMore)}
                      className="rounded-full px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink disabled:opacity-50"
                    >
                      {tr(showMore ? "Menos opciones ▴" : tx`Más opciones (${hiddenCount}) ▾`)}
                    </button>
                  )}
                </div>
              )}
              <form onSubmit={onSubmit} className="flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={awaiting}
                  placeholder={
                    tr(awaiting
                      ? "Completá la tarjeta de arriba para seguir"
                      : stage === "listo"
                        ? "Preguntale algo, ej.: ¿y si el lunes tengo que pagar $5 M?"
                        : "Escribile a TesorerIA…")
                  }
                  className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-canvas disabled:text-ink-muted"
                />
                <Button type="submit" size="lg" disabled={!input.trim() || busy || awaiting} className="h-11">
                  {tr("Enviar")}
                </Button>
              </form>
              <p className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] text-ink-muted">
                <span className={cn(iol?.mock && "hidden sm:inline")}>{tr("No es asesoramiento financiero. Las proyecciones son una estimación, no garantía.")}</span>
                <Link href="/audit" className="text-brand hover:underline">
                  {tr("Registro de auditoría")}
                </Link>
              </p>
            </div>
          </div>
          </section>
          <section inert={view !== "calculator"} aria-label={tr("Calculadora de caja parada")} className={cn(PANEL, view !== "calculator" && "invisible translate-x-full opacity-0")}>
            <CalculatorPanel active={view === "calculator"} onUse={continueWithCash} />
          </section>
        </div>
      </main>

      <input
        id={CALENDAR_INPUT}
        type="file"
        accept=".xlsx,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadCalendar(f);
          e.target.value = "";
        }}
      />
      <input
        id={FLOW_INPUT}
        type="file"
        accept=".xlsx,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadFlow(f);
          e.target.value = "";
        }}
      />

      {mapping?.proposal && mapping.uploadId && (
        <MappingModal
          proposal={mapping.proposal}
          onCancel={() => setMapping(null)}
          onConfirm={async (map) => {
            const res = await api.confirmFlowMapping(mapping.uploadId!, map, { silent: true });
            setMapping(null);
            userSays("Confirmé el mapeo");
            handleFlow(res);
          }}
        />
      )}
    </div>
  );
}

/** Mensaje del tesorero: el texto aparece de a poco (mientras "habla") y la tarjeta al terminar. */
function AssistantBubble({
  msg,
  animate,
  card,
  onTick,
  onDone,
}: {
  msg: Msg;
  animate: boolean;
  card: ReactNode;
  onTick: () => void;
  onDone: () => void;
}) {
  const [typed, setShown] = useState(animate ? 0 : Infinity);
  const text = tr(msg.text);
  const total = text.length;
  // Cuando deja de "hablar", el texto se ve completo (sin setState en el efecto).
  const shown = animate ? typed : total;

  useEffect(() => {
    if (!animate) return;
    const t = setInterval(() => {
      setShown((s) => {
        const next = Math.min(total, s + 3);
        if (next >= total) clearInterval(t);
        return next;
      });
    }, 22);
    return () => clearInterval(t);
  }, [animate, total]);

  useEffect(() => {
    onTick();
    if (animate && shown >= total) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const finished = shown >= total;
  return (
    <div className="flex flex-col items-start gap-2">
      {msg.tools && msg.tools.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {msg.tools.map((c, i) => (
            <Badge key={i} tone="info" title={tr(JSON.stringify(c.input))}>
              {tr(TOOL_LABEL[c.name] ?? c.name)}
            </Badge>
          ))}
        </div>
      )}
      {text && (
        <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 shadow-sm">
          <Markdown text={finished ? text : closeMarkdown(text.slice(0, shown))} />
        </div>
      )}
      {card && finished && <div className="w-full">{card}</div>}
    </div>
  );
}

/** Cierra la negrita/cursiva que quedó abierta a mitad del tipeo, para no mostrar asteriscos sueltos. */
function closeMarkdown(partial: string): string {
  let t = partial.replace(/\*+$/, "");
  if ((t.match(/\*\*/g) ?? []).length % 2 === 1) t += "**";
  const singles = (t.replace(/\*\*/g, "").match(/\*/g) ?? []).length;
  if (singles % 2 === 1) t += "*";
  return t;
}

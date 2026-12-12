import { Stepper, type Step } from "@/components/ui";

const STEPS = [
  { href: "/onboarding", label: "Empresa y política" },
  { href: "/datos", label: "Datos" },
  { href: "/analisis", label: "Análisis" },
  { href: "/plan", label: "Plan" },
  { href: "/operar", label: "Operar" },
];

/** Stepper del flujo principal; `current` es el índice de la página actual. */
export function FlowSteps({ current }: { current: number }) {
  const steps: Step[] = STEPS.map((s, i) => ({
    ...s,
    state: i < current ? "done" : i === current ? "current" : "upcoming",
  }));
  return <Stepper steps={steps} className="mb-6 flex-wrap" />;
}

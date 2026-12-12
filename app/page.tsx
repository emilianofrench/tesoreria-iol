import { Card, LinkButton } from "@/components/ui";

// TODO(F-3): redirigir a /onboarding si no hay onboarding, o a /plan si lo hay (GET /api/onboarding).
export default function Home() {
  return (
    <div className="flex flex-col gap-6">
      <Card tone="deep" padding="lg" className="overflow-hidden">
        <p className="text-sm font-medium text-white/70">Tesorero IOL</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Que la plata de tu empresa trabaje, sin quedarte nunca sin efectivo para pagar.
        </h1>
        <p className="mt-3 max-w-xl text-white/75">
          Subí tu calendario de pagos, definí tu política y te armamos un plan en tres capas con
          cauciones y FCI en IOL. La IA propone y explica, el código calcula y vos aprobás.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <LinkButton href="/onboarding" size="lg" variant="inverse">
            Empezar
          </LinkButton>
          <LinkButton href="/ui" size="lg" variant="inverseGhost">
            Ver design system
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}

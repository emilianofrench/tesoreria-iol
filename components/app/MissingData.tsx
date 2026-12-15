import { Alert, LinkButton } from "@/components/ui";
import { tr } from "@/lib/i18n";

/** Se muestra cuando la API devuelve MISSING_DATA (falta onboarding, calendario o plan). */
export function MissingData({ message, href, cta }: { message: string; href: string; cta: string }) {
  return (
    <Alert
      tone="warning"
      title={tr("Faltan datos")}
      action={
        <LinkButton href={href} size="sm">
          {tr(cta)}
        </LinkButton>
      }
    >
      {tr(message)}
    </Alert>
  );
}

export function PageLoading() {
  return (
    <div className="flex flex-col gap-4">
      <div className="h-8 w-64 animate-pulse rounded-md bg-lavender" />
      <div className="h-40 animate-pulse rounded-2xl bg-surface" />
      <div className="h-64 animate-pulse rounded-2xl bg-surface" />
    </div>
  );
}

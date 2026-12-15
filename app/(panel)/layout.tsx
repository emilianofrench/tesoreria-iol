import { AppFooter } from "@/components/layout/AppFooter";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { DisplayControls } from "@/components/layout/Theme";
import { MobileNav } from "@/components/layout/MobileNav";

/** Vista "panel" (detalle): las páginas clásicas con la sidebar. La vista principal es el chat en `/`. */
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full lg:flex">
      <AppSidebar />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {process.env.IOL_MOCK === "true" && <DemoBanner />}
        <MobileNav />
        <DisplayControls tone="surface" className="mx-auto hidden w-full max-w-6xl justify-end px-8 pt-4 lg:flex" />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 lg:pt-3">{children}</main>
        <AppFooter />
      </div>
    </div>
  );
}

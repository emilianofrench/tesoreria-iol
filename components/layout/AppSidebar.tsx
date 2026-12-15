import { Suspense } from "react";
import { Brand } from "./Brand";
import { IolStatusCard } from "./IolStatusPill";
import { NavList, SidebarNav } from "./SidebarNav";
import { DisplayControls } from "./Theme";

/** Sidebar fija de escritorio (lg+). En mobile se usa MobileNav. */
export function AppSidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-brand-deep lg:flex">
      <div className="px-5 pt-5 pb-6">
        <Brand />
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {/* usePathname puede suspender con cacheComponents: fallback sin ítem activo. */}
        <Suspense fallback={<NavList pathname={null} />}>
          <SidebarNav />
        </Suspense>
      </div>
      <div className="border-t border-white/10 p-3">
        <DisplayControls className="mb-3" />
        <IolStatusCard />
      </div>
    </aside>
  );
}

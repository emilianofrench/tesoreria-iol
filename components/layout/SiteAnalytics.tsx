"use client";

import { Analytics } from "@vercel/analytics/next";

/** Web Analytics sin el hash de la URL: en /calculadora lleva los montos que cargó el visitante. */
export function SiteAnalytics() {
  return <Analytics beforeSend={(e) => ({ ...e, url: e.url.split("#")[0] })} />;
}

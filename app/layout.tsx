import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { LangRoot } from "@/components/layout/LangRoot";
import { Starfield } from "@/components/layout/Starfield";
import { SiteAnalytics } from "@/components/layout/SiteAnalytics";
import { Toaster } from "@/components/ui/Toaster";
import { BOOT_SCRIPT } from "@/lib/boot-script";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://tesoreria-iol.vercel.app";
const TITLE = "TesorerIA · el tesorero con IA para PyMEs";
const DESCRIPTION =
  "Arma un plan para que la caja de tu empresa rinda en IOL sin que falte plata para ningún pago. 2.º puesto en el HackaIOL (ITBA × IOL Inversiones).";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { languages: { "es-AR": "/", en: "/en" } },
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { type: "website", locale: "es_AR", url: "/", siteName: "TesorerIA", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" suppressHydrationWarning className={`${inter.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">
        <LangRoot>
          {children}
          <Starfield />
          <Toaster />
        </LangRoot>
        <SiteAnalytics />
      </body>
    </html>
  );
}

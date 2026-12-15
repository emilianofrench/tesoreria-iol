import type { Metadata } from "next";
import { ChatApp } from "@/components/chat/ChatApp";

const TITLE = "TesorerIA · the AI treasurer for small businesses";
const DESCRIPTION = "Builds a plan so your company's cash earns a return at IOL without ever missing a payment. 2nd place at HackaIOL (ITBA × IOL Inversiones).";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/en", languages: { "es-AR": "/", en: "/en" } },
  openGraph: { type: "website", locale: "en_US", url: "/en", siteName: "TesorerIA", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/** La misma app, en inglés: LangRoot cambia el idioma al ver esta ruta. */
export default function HomeEn() {
  return <ChatApp />;
}

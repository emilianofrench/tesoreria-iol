import type { Metadata } from "next";
import { ChatApp } from "@/components/chat/ChatApp";

const TITLE = "¿Cuánto pierde tu caja parada? · TesorerIA";
const DESCRIPTION = "Calculá en segundos cuánto deja de ganar tu empresa por tener la plata quieta en la cuenta, con tasas reales de FCI money market.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/calculadora" },
  openGraph: { type: "website", locale: "es_AR", url: "/calculadora", siteName: "TesorerIA", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/** El mismo tesorero, con la calculadora abierta en vez del chat. Es la dirección que se comparte. */
export default function CalculadoraPage() {
  return <ChatApp startView="calculator" />;
}

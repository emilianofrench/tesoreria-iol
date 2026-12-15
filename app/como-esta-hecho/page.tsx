import type { Metadata } from "next";
import { HowItsBuilt } from "@/components/about/HowItsBuilt";

const TITLE = "Cómo está hecho · TesorerIA";
const DESCRIPTION = "Arquitectura, seguridad y decisiones de TesorerIA: qué hace la IA, qué calcula el código y qué aprueba el dueño.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/como-esta-hecho" },
  openGraph: { type: "article", locale: "es_AR", url: "/como-esta-hecho", siteName: "TesorerIA", title: TITLE, description: DESCRIPTION },
};

export default function ComoEstaHechoPage() {
  return <HowItsBuilt />;
}

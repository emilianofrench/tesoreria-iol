import { ImageResponse } from "next/og";

/** Tarjeta que se ve al compartir el link (LinkedIn, WhatsApp, X…). */
export const alt = "TesorerIA: el tesorero con IA para PyMEs, conectado a IOL. 2.º puesto en el HackaIOL.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "linear-gradient(160deg, #0b0b0d 0%, #16161a 60%, #1f2026 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              padding: "10px 22px",
              borderRadius: 999,
              border: "2px solid #9696ff",
              color: "#c8c8ff",
              fontSize: 28,
              fontWeight: 600,
            }}
          >
            2.º puesto · HackaIOL
          </div>
          <div style={{ display: "flex", color: "#a9aeb8", fontSize: 26 }}>ITBA × IOL Inversiones</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "baseline", fontSize: 140, fontWeight: 800, letterSpacing: -6, lineHeight: 1 }}>
            <span>tesorer</span>
            <span style={{ color: "#9696ff", marginLeft: -22 }}>IA</span>
          </div>
          <div style={{ display: "flex", fontSize: 40, color: "#e6e7ea", maxWidth: 1040, lineHeight: 1.25 }}>
            El tesorero con IA para PyMEs: que la caja rinda en IOL sin que falte plata para ningún pago.
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 26, color: "#a9aeb8" }}>
          <span>Plan en tres capas · escalera de cauciones · guardián de liquidez</span>
          <span style={{ color: "#ffffff", fontWeight: 600 }}>Bearish &amp; Chill</span>
        </div>
      </div>
    ),
    size,
  );
}

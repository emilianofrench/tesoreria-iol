import { ImageResponse } from "next/og";

/** Tarjeta que se ve al compartir la calculadora. */
export const alt = "¿Cuánto pierde tu caja parada? Calculadora gratis de TesorerIA para PyMEs.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function CalculadoraImage() {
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
            Calculadora gratis
          </div>
          <div style={{ display: "flex", color: "#a9aeb8", fontSize: 26 }}>con tasas reales</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 104, fontWeight: 800, letterSpacing: -4, lineHeight: 1.05, maxWidth: 1000 }}>¿Cuánto pierde tu caja parada?</div>
          <div style={{ display: "flex", fontSize: 40, color: "#e6e7ea", maxWidth: 1040, lineHeight: 1.25 }}>
            Poné el saldo de tu empresa y mirá cuánto dejás de ganar por día, por mes y por año.
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 26, color: "#a9aeb8" }}>
          <span>Sin login y sin guardar tus datos</span>
          <span style={{ color: "#ffffff", fontWeight: 600 }}>TesorerIA</span>
        </div>
      </div>
    ),
    size,
  );
}

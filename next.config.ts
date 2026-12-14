import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Para abrir el servidor de desarrollo desde un túnel (demo remota).
  allowedDevOrigins: ["*.trycloudflare.com", "*.ngrok-free.app", "*.ngrok.app"],
  // Archivos que se leen con rutas armadas en runtime: incluirlos en las funciones de Vercel.
  outputFileTracingIncludes: {
    "/**": ["./data/fixtures/**", "./data/feriados.json", "./data/samples/**"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

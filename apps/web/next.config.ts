import type { NextConfig } from "next";

// La web y la API comparten origen: el navegador habla con /api/* y Next lo reenvía
// a la API. Así la cookie de sesión (httpOnly, SameSite) funciona sin CORS.
// API_URL se lee al compilar (las rewrites quedan en el manifiesto) y al arrancar.
const apiUrl = (process.env.API_URL ?? "http://localhost:3000").replace(/\/$/, "");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // El token de invitación va en el fragmento (#), que nunca viaja en el Referer; igual no se envía.
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Solo HTTPS por un año (el navegador lo ignora en http://localhost).
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  // Una ventana abierta desde otro sitio no puede manipular la de Cumplia (ni al revés).
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const config: NextConfig = {
  // Las compilaciones de pruebas y del manual van a su propia carpeta (NEXT_DIST_DIR):
  // así no pisan la de quien está usando la app en su máquina.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // Indicador de desarrollo (solo `next dev`) abajo a la derecha: a la izquierda tapaba el menú lateral.
  devIndicators: { position: "bottom-right" },
  // Solo `next dev`: hosts extra (p. ej. la IP de la PC en la red) desde los que se puede usar el
  // servidor de desarrollo, para probar desde el celular. Sin esto Next bloquea la recarga en caliente.
  allowedDevOrigins: process.env.ALLOWED_DEV_ORIGINS?.split(",")
    .map((host) => host.trim())
    .filter(Boolean),
  experimental: {
    // Evidencia de hasta 10 MB + el "sobre" multipart: el valor por defecto (10 MB) la cortaría.
    // El límite real lo aplica la API.
    proxyClientMaxBodySize: "12mb",
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;

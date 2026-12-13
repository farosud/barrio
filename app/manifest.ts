import type { MetadataRoute } from "next";

// Ticket 024: the minimal web app manifest, served at /manifest.webmanifest
// and linked from every page by Next. Colors are the design tokens in
// app/globals.css (--bg-base). The icons are small placeholders in
// public/icons until there is a real logo. No offline caching: the service
// worker (public/sw.js) only handles push.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Barrio",
    short_name: "Barrio",
    description: "el calendario semanal de tu comunidad",
    lang: "es-AR",
    start_url: "/",
    display: "standalone",
    background_color: "#0d0d0f",
    theme_color: "#0d0d0f",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SignalDesk",
    short_name: "SignalDesk",
    description: "Breakout setups shown only where the rule passed testing, with position sizing and a practice journal.",
    start_url: "/",
    display: "standalone",
    background_color: "#0e1112",
    theme_color: "#0e1112",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
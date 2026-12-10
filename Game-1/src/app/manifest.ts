import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bible Adventure — Sanctuary Core",
    short_name: "Sanctuary",
    description: "Cozy Bilingual Church Youth RPG & Physical Bible Companion",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF6EE",
    theme_color: "#FAF6EE",
    lang: "th",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

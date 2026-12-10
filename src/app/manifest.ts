import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FoundYou",
    short_name: "FoundYou",
    description: "Meet a stranger. Keep a friend.",
    start_url: "/match",
    display: "standalone",
    background_color: "#FDF6E6",
    theme_color: "#FDF6E6",
    orientation: "portrait",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

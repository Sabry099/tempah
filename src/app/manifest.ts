import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tempah: orders for home food sellers",
    short_name: "Tempah",
    description: "One order link for your customers, one tidy list for you.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#fbf7f0",
    theme_color: "#3a7f30",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/maskable-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

export default function manifest() {
  return {
    id: "/",
    name: "HousingFinder",
    short_name: "HousingFinder",
    description: "Find housing, compare homes, and request viewings.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#111315",
    theme_color: "#111315",
    categories: ["lifestyle", "education"],
    // Long-press the installed app icon to jump straight to these.
    shortcuts: [
      { name: "Explore homes", short_name: "Explore", url: "/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Map", short_name: "Map", url: "/map", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Viewings", short_name: "Viewings", url: "/appointments", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

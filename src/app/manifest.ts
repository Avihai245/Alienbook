import type { MetadataRoute } from "next";

/**
 * Web app manifest: makes Alienbook installable ("Install app" / "Add to Home Screen").
 * The only service worker (public/sw.js) shows chat notifications. It caches nothing for offline use, so a shared
 * device can never show one being's feed, messages or notifications to the next.
 * Icons are rendered from public/favicon.svg (see public/icons/).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Alienbook: Share your life with the universe.",
    short_name: "Alienbook",
    description: "The social network for everyone, from Earth to the farthest star. Share photos, stories and videos, meet new people and talk about anything. Powered by karma, built on truth.",
    start_url: "/feed",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#000000",
    theme_color: "#000000",
    lang: "en",
    dir: "ltr",
    categories: ["social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "Notifications", url: "/notifications" },
      { name: "Messages", url: "/messages" },
      { name: "Profile", url: "/profile" },
    ],
  };
}

"use client";

import { useEffect } from "react";
import { primeSounds } from "../lib/sounds";

// App-wide PWA setup, mounted once in the root layout:
// - registers /public/sw.js in production builds only, so `next dev` never serves cached assets
// - clears the home-screen icon badge (set by push notifications) whenever the app is open
// - unlocks audio on the first tap so interface sounds can play later
export default function ServiceWorkerRegistration() {
  useEffect(() => {
    primeSounds();
    function clearBadge() {
      if (document.visibilityState !== "visible") return;
      navigator.clearAppBadge?.().catch(() => {});
      navigator.serviceWorker?.controller?.postMessage({ type: "clear-badge" });
    }
    clearBadge();
    document.addEventListener("visibilitychange", clearBadge);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch((error) => console.error("Service worker registration failed:", error));
    }
    return () => document.removeEventListener("visibilitychange", clearBadge);
  }, []);

  return null;
}

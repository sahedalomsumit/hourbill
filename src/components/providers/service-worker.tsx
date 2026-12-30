"use client";

import { useEffect } from "react";
import { BASE_PATH } from "@/lib/constants";

/** Registers the service worker in production builds only. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Make sure a stale worker from a previous prod build never serves dev.
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((registration) => void registration.unregister());
      });
      return;
    }

    const register = async () => {
      try {
        // Scope defaults to the worker's own directory, which is exactly the
        // app's base path — correct for a GitHub Pages project site too.
        const registration = await navigator.serviceWorker.register(`${BASE_PATH}/sw.js`);
        if (registration.waiting) {
          registration.waiting.postMessage({ type: "SKIP_WAITING" });
        }
      } catch (error) {
        console.warn("[pwa] service worker registration failed", error);
      }
    };

    void register();
  }, []);

  return null;
}

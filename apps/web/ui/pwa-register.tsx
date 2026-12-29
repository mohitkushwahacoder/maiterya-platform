"use client";

import { useEffect } from "react";

/* ── Service-worker registration (R5 PWA evaluation): enables the offline
   navigation fallback. Registered after load so it never competes with the
   first paint; fails silently where service workers are unavailable. ── */

export function PwaRegister() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* unavailable/blocked — the site works without the offline shell */
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}

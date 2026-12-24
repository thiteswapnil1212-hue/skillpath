"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * Registers the offline service worker and shows an honest offline banner.
 * Pages already opened keep working from cache; anything needing the
 * network says so instead of pretending. Python missions run in the
 * browser after Pyodide's first online load.
 */
export function OfflineSupport() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  return (
    <p role="status" className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-[#29200f] px-4 py-2 text-center text-xs font-semibold text-[#e8bd64]">
      <WifiOff size={13} aria-hidden="true" />
      Offline mode — pages you opened before are running from cache. New data will load when the internet returns.
    </p>
  );
}

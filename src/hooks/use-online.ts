"use client";

import { useEffect, useState } from "react";

const ONLINE_EVENT = "im:online-change";

export function notifyOnlineChange(online: boolean) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ONLINE_EVENT, { detail: online }));
  }
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      if (typeof detail === "boolean") setOnline(detail);
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener(ONLINE_EVENT, onCustom);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener(ONLINE_EVENT, onCustom);
    };
  }, []);

  return online;
}

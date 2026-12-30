"use client";

import { useEffect, useRef, useState } from "react";
import { onDataChange } from "@/lib/offline/repo";
import { useOnline } from "@/hooks/use-online";

interface AsyncState<T> {
  data: T;
  loading: boolean;
  error: string | null;
}

/**
 * Reads from IndexedDB and re-runs whenever local data changes or the browser
 * comes back online. This is what makes every screen offline-capable.
 */
export function useLocalQuery<T>(
  loader: () => Promise<T>,
  deps: unknown[] = [],
  initial: T,
): AsyncState<T> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({
    data: initial,
    loading: true,
    error: null,
  });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const online = useOnline();
  const [tick, setTick] = useState(0);
  const depsKey = JSON.stringify(deps);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const data = await loaderRef.current();
        if (!cancelled) setState({ data, loading: false, error: null });
      } catch (error) {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            loading: false,
            error: error instanceof Error ? error.message : "Unable to load data",
          }));
        }
      }
    };
    void run();
    const unsubscribe = onDataChange(() => void run());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [depsKey, tick]);

  // Re-read when connectivity returns so synced data appears immediately.
  useEffect(() => {
    if (online) setTick((n) => n + 1);
  }, [online]);

  return { ...state, reload: () => setTick((n) => n + 1) };
}

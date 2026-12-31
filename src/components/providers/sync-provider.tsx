"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAppwrite } from "@/lib/appwrite/client";
import {
  getSyncState,
  initSyncState,
  refreshPendingCount,
  runSync,
  subscribeSyncState,
  type SyncReport,
} from "@/lib/offline/sync";
import { useAuth } from "@/components/providers/auth-provider";
import { onDataChange } from "@/lib/offline/repo";
import { notifyOnlineChange } from "@/hooks/use-online";

/** Keeps IndexedDB and Appwrite in sync. */
export function SyncProvider() {
  const { user, configured, localMode } = useAuth();
  const [state, setState] = useState(getSyncState());
  const sdkRef = useRef(getAppwrite());
  const syncingRef = useRef(false);

  useEffect(() => {
    const unsubscribe = subscribeSyncState(() => setState({ ...getSyncState() }));
    void initSyncState();
    return unsubscribe;
  }, []);

  const sync = useCallback(async () => {
    const sdk = sdkRef.current;
    if (!sdk || !user || localMode || syncingRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    syncingRef.current = true;
    try {
      await runSync(sdk.tables, sdk.databaseId, user.id);
    } finally {
      syncingRef.current = false;
    }
  }, [user, localMode]);

  // Online / offline detection
  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const update = () => {
      const isOnline = navigator.onLine;
      notifyOnlineChange(isOnline);
      if (isOnline) void sync();
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [sync]);

  // Initial sync once signed in
  useEffect(() => {
    if (!user || localMode || !configured) return;
    void sync();
  }, [user, localMode, configured, sync]);

  // Periodic safety net: retry while changes are pending
  useEffect(() => {
    if (!user || localMode) return;
    const interval = window.setInterval(() => {
      if (state.pendingCount > 0 && navigator.onLine) void sync();
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [user, localMode, state.pendingCount, sync]);

  // Refresh the pending badge when data changes locally, then push shortly
  // afterwards so the cloud copy stays current without waiting for the timer.
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = onDataChange((source) => {
      void refreshPendingCount();
      if (source === "remote") return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void sync();
      }, 1200);
    });
    return () => {
      unsubscribe();
      if (timer) window.clearTimeout(timer);
    };
  }, [sync]);

  return null;
}

export function useSync() {
  const { user, configured, localMode } = useAuth();
  const [online, setOnline] = useState(true);
  const [report, setReport] = useState<SyncReport | null>(null);
  const state = useSyncState();

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const syncNow = useCallback(async () => {
    const sdk = getAppwrite();
    if (!sdk || !user) return;
    const result = await runSync(sdk.tables, sdk.databaseId, user.id);
    setReport(result);
    return result;
  }, [user]);

  return useMemo(
    () => ({
      state,
      online,
      report,
      syncNow,
      localMode,
      configured,
      canSync: Boolean(user) && configured && !localMode,
    }),
    [state, online, report, syncNow, localMode, configured, user],
  );
}

export function useSyncState() {
  const [, force] = useState(0);
  useEffect(() => {
    const unsubscribe = subscribeSyncState(() => force((n) => n + 1));
    return unsubscribe;
  }, []);
  return getSyncState();
}

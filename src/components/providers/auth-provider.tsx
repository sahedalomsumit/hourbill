"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getAppwrite } from "@/lib/appwrite/client";
import { APPWRITE_CONFIGURED, LOCAL_USER_ID } from "@/lib/constants";
import { adoptLocalRecords, ensureUserDefaults, getDataCounts } from "@/lib/offline/repo";
import { getDB } from "@/lib/offline/db";

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  localMode: boolean;
  configured: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ADOPT_FLAG = "im:local-data-adopted";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [localMode, setLocalMode] = useState(!APPWRITE_CONFIGURED);
  const mounted = useRef(true);

  const bootstrapLocal = useCallback(async () => {
    await ensureUserDefaults(LOCAL_USER_ID);
    if (!mounted.current) return;
    setUser({ id: LOCAL_USER_ID, email: "Local workspace" });
    setLocalMode(true);
    setLoading(false);
  }, []);

  const adoptIfNeeded = useCallback(async (userId: string) => {
    if (typeof window === "undefined") return;
    if (window.localStorage.getItem(`${ADOPT_FLAG}:${userId}`)) return;
    const db = await getDB();
    const localProfile = await db.get("profiles", LOCAL_USER_ID);
    const counts = await getDataCounts(userId);
    if (localProfile && counts.clients + counts.invoices + counts.payments === 0) {
      await adoptLocalRecords(LOCAL_USER_ID, userId);
    }
    window.localStorage.setItem(`${ADOPT_FLAG}:${userId}`, "1");
  }, []);

  const loadSession = useCallback(async () => {
    const sdk = getAppwrite();
    if (!sdk) {
      await bootstrapLocal();
      return;
    }

    try {
      const account = await sdk.account.get();
      if (!mounted.current) return;
      setUser({ id: account.$id, email: account.email, name: account.name });
      setLocalMode(false);
      setLoading(false);
      try {
        await adoptIfNeeded(account.$id);
        await ensureUserDefaults(account.$id);
      } catch (error) {
        console.warn("[auth] local data adoption skipped", error);
      }
    } catch {
      // No valid session: Appwrite answers 401 for guests.
      if (!mounted.current) return;
      setUser(null);
      setLocalMode(false);
      setLoading(false);
    }
  }, [adoptIfNeeded, bootstrapLocal]);

  useEffect(() => {
    mounted.current = true;
    void loadSession();
    return () => {
      mounted.current = false;
    };
  }, [loadSession]);

  const signOut = useCallback(async () => {
    const sdk = getAppwrite();
    if (sdk) {
      try {
        await sdk.account.deleteSession("current");
      } catch {
        // Already signed out (or the session expired) — carry on.
      }
    }
    setUser(null);
    // Never leave authenticated HTML in the service worker cache.
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("hb-pages-") || key.startsWith("im-pages-"))
          .map((key) => caches.delete(key)),
      );
    }
    window.location.href = "/login";
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      localMode,
      configured: APPWRITE_CONFIGURED,
      signOut,
      refresh: loadSession,
    }),
    [user, loading, localMode, signOut, loadSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

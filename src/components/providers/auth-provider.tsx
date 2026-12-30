"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { LOCAL_USER_ID, SUPABASE_CONFIGURED } from "@/lib/constants";
import { adoptLocalRecords, ensureUserDefaults, getDataCounts } from "@/lib/offline/repo";
import { getDB } from "@/lib/offline/db";

export interface AuthUser {
  id: string;
  email: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  session: Session | null;
  loading: boolean;
  localMode: boolean;
  configured: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ADOPT_FLAG = "im:local-data-adopted";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [localMode, setLocalMode] = useState(!SUPABASE_CONFIGURED);
  const clientRef = useRef<SupabaseClient | null>(null);

  const bootstrapLocal = useCallback(async () => {
    await ensureUserDefaults(LOCAL_USER_ID);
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

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    clientRef.current = client;

    if (!client) {
      void bootstrapLocal();
      return;
    }

    let active = true;

    const applySession = async (nextSession: Session | null) => {
      if (!active) return;
      if (nextSession?.user) {
        setSession(nextSession);
        setUser({ id: nextSession.user.id, email: nextSession.user.email ?? "" });
        setLocalMode(false);
        setLoading(false);
        try {
          await adoptIfNeeded(nextSession.user.id);
          await ensureUserDefaults(nextSession.user.id);
        } catch (error) {
          console.warn("[auth] local data adoption skipped", error);
        }
      } else {
        setSession(null);
        setUser(null);
        setLocalMode(false);
        setLoading(false);
      }
    };

    client.auth.getSession().then(({ data }) => applySession(data.session));

    const { data: subscription } = client.auth.onAuthStateChange((_event, nextSession) => {
      void applySession(nextSession);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [adoptIfNeeded, bootstrapLocal]);

  const signOut = useCallback(async () => {
    const client = clientRef.current;
    if (client) {
      await client.auth.signOut();
    }
    setUser(null);
    setSession(null);
    // Never leave authenticated HTML in the service worker cache.
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith("im-pages-")).map((key) => caches.delete(key)),
      );
    }
    if (!client) window.location.href = "/login";
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      loading,
      localMode,
      configured: SUPABASE_CONFIGURED,
      signOut,
    }),
    [user, session, loading, localMode, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/ui/logo";
import { useAuth } from "@/components/providers/auth-provider";

/** Client-side guard on top of the server middleware. */
export function AppGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, configured, localMode } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user && configured && !localMode) {
      router.replace("/login");
    }
  }, [loading, user, configured, localMode, router]);

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background">
        <LogoMark size={48} />
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          Loading your workspace…
        </div>
      </div>
    );
  }

  if (!user && configured) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background">
        <LogoMark size={48} />
        <p className="text-sm text-muted-foreground">Redirecting to sign in…</p>
      </div>
    );
  }

  return <>{children}</>;
}

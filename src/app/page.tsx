"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/ui/logo";

/**
 * Static hosting has no server to issue a redirect, so the entry route hands
 * over to the dashboard in the browser.
 */
export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);

  return (
    <div className="flex min-h-dvh items-center justify-center gap-3 bg-background">
      <LogoMark size={36} />
      <p className="text-sm text-muted-foreground">Opening your workspace…</p>
    </div>
  );
}

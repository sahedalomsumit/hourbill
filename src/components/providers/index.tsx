"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/switch";
import { AuthProvider } from "@/components/providers/auth-provider";
import { SyncProvider } from "@/components/providers/sync-provider";
import { ServiceWorkerRegister } from "@/components/providers/service-worker";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      enableColorScheme
      storageKey="im-theme"
      disableTransitionOnChange
    >
      <AuthProvider>
        <TooltipProvider delayDuration={200}>
          <SyncProvider />
          <ServiceWorkerRegister />
          {children}
          <Toaster
            position="top-right"
            richColors
            closeButton
            toastOptions={{
              classNames: {
                toast:
                  "font-sans border-border bg-card text-card-foreground shadow-elevated",
                description: "text-muted-foreground",
              },
            }}
          />
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

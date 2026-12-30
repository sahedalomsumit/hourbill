import { AppGuard } from "@/components/providers/app-guard";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppGuard>
      <div className="flex min-h-dvh bg-background">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl">{children}</div>
          </main>
          <footer className="border-t border-border/60 px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <span>
                {APP_NAME} — {APP_TAGLINE}
              </span>
              <span>Your data is stored locally first, then synced to your private workspace.</span>
            </div>
          </footer>
        </div>
      </div>
    </AppGuard>
  );
}

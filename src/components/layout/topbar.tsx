"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Clock3, FileText, Menu, Play, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SidebarContent } from "@/components/layout/sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SyncIndicator } from "@/components/layout/sync-indicator";
import { LogoMark } from "@/components/ui/logo";

const TITLES: Record<string, string> = {
  dashboard: "Dashboard",
  invoices: "Invoices",
  clients: "Clients",
  payments: "Payments",
  reports: "Reports",
  settings: "Settings",
  "time-tracker": "Time tracker",
};

export function Topbar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const segments = pathname.split("/").filter(Boolean);
  const isTracker = searchParams.get("workspace") === "tracker" ||
    (searchParams.get("workspace") !== "invoices" && segments[0] === "time-tracker");
  const title = segments[0] === "time-tracker" && segments[1] === "projects"
      ? "Projects"
      : segments[0] === "time-tracker" && segments[1] === "project-types"
        ? "Project Types"
      : isTracker
        ? "Dashboard"
      : TITLES[segments[0]] ?? "Hour Bill";

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border/80 bg-background/90 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:gap-3 sm:px-6">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </Button>
        </SheetTrigger>
        <SheetContent className="p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="h-full overflow-y-auto p-2">
            <SidebarContent onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <Link href={isTracker ? "/time-tracker?workspace=tracker" : "/dashboard?workspace=invoices"} className="flex min-w-0 shrink-0 items-center gap-2 lg:hidden" aria-label={isTracker ? "Time Tracker dashboard" : "Hour Bill dashboard"}>
        <LogoMark size={26} className="shrink-0" />
        <span className="hidden whitespace-nowrap text-sm font-bold min-[360px]:inline">{isTracker ? "Time Tracker" : "Hour Bill"}</span>
      </Link>

      <div className="hidden min-w-0 lg:block">
        <h1 className="truncate text-lg font-semibold">{title}</h1>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <div className="flex items-center rounded-lg border border-border bg-card p-0.5" aria-label="Workspace">
          <Link href="/dashboard?workspace=invoices" aria-current={!isTracker ? "page" : undefined} className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors sm:px-3 ${!isTracker ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            <FileText className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Invoices</span>
          </Link>
          <Link href="/time-tracker?workspace=tracker" aria-current={isTracker ? "page" : undefined} className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors sm:px-3 ${isTracker ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            <Clock3 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Time Tracker</span>
          </Link>
        </div>
        <form
          className="relative hidden md:block"
          onSubmit={(event) => {
            event.preventDefault();
            if (search.trim() && isTracker) {
              window.dispatchEvent(new CustomEvent("tracker-search", { detail: search.trim() }));
            } else if (search.trim()) {
              router.push(`/invoices?q=${encodeURIComponent(search.trim())}${isTracker ? "&workspace=tracker" : ""}`);
            }
          }}
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={isTracker ? "Search time entries…" : "Search invoices…"}
            aria-label={isTracker ? "Search time entries" : "Search invoices"}
            className="h-9 w-44 rounded-lg border border-input bg-card pl-8 pr-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:w-56"
          />
        </form>

        <SyncIndicator compact />

        <ThemeToggle />

        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link href={isTracker ? "/time-tracker?start=1&workspace=tracker" : "/invoices/new"}>
            {isTracker ? <><Play className="h-4 w-4" /> Start timer</> : <><Plus className="h-4 w-4" /> New invoice</>}
          </Link>
        </Button>
      </div>
    </header>
  );
}

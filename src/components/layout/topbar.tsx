"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Plus, Search } from "lucide-react";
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
};

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const segments = pathname.split("/").filter(Boolean);
  const title = TITLES[segments[0]] ?? "Invoices Master";

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/80 bg-background/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </Button>
        </SheetTrigger>
        <SheetContent className="p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="p-2">
            <SidebarContent onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <Link href="/dashboard" className="flex items-center gap-2 lg:hidden" aria-label="Invoices Master">
        <LogoMark size={26} />
        <span className="text-sm font-bold">Invoices Master</span>
      </Link>

      <div className="hidden min-w-0 lg:block">
        <h1 className="truncate text-lg font-semibold">{title}</h1>
      </div>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <form
          className="relative hidden md:block"
          onSubmit={(event) => {
            event.preventDefault();
            if (search.trim()) {
              router.push(`/invoices?q=${encodeURIComponent(search.trim())}`);
            }
          }}
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search invoices…"
            aria-label="Search invoices"
            className="h-9 w-44 rounded-lg border border-input bg-card pl-8 pr-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:w-56"
          />
        </form>

        <div className="hidden sm:block">
          <SyncIndicator compact />
        </div>

        <ThemeToggle />

        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link href="/invoices/new">
            <Plus className="h-4 w-4" />
            New invoice
          </Link>
        </Button>
      </div>
    </header>
  );
}

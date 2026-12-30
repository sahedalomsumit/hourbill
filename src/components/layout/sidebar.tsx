"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CreditCard,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  Plus,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Logo } from "@/components/ui/logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/providers/auth-provider";
import { SyncIndicator } from "@/components/layout/sync-indicator";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1" aria-label="Main navigation">
      {NAV.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary/15 text-foreground dark:bg-primary/15"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "h-[18px] w-[18px]",
                active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
              )}
            />
            {item.label}
            {active ? (
              <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, localMode, signOut } = useAuth();
  const initials = (user?.email || "IM").slice(0, 2).toUpperCase();

  return (
    <div className="flex h-full flex-col">
      <div className="px-3 pb-4 pt-2">
        <Link href="/dashboard" onClick={onNavigate} aria-label="Invoices Master dashboard">
          <Logo showTagline />
        </Link>
      </div>

      <div className="px-2 pb-4">
        <Button asChild className="w-full justify-start gap-2">
          <Link href="/invoices/new" onClick={onNavigate}>
            <Plus className="h-4 w-4" />
            New invoice
          </Link>
        </Button>
      </div>

      <div className="px-2">
        <NavLinks onNavigate={onNavigate} />
      </div>

      <div className="mt-auto space-y-3 px-3 pt-6">
        <SyncIndicator />
        <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-card/60 p-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-2xs font-bold text-foreground dark:text-primary">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">
              {localMode ? "Local workspace" : user?.email}
            </p>
            <p className="truncate text-2xs text-muted-foreground">
              {localMode ? "Saved in this browser" : "Signed in"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar lg:flex lg:flex-col">
      <div className="sticky top-0 h-dvh p-2">
        <SidebarContent />
      </div>
    </aside>
  );
}

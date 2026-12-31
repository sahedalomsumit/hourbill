"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CreditCard,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  LogOut,
  FolderKanban,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Logo } from "@/components/ui/logo";
import { useAuth } from "@/components/providers/auth-provider";
import { getProfile, onDataChange } from "@/lib/offline/repo";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/time-tracker/projects?workspace=invoices", label: "Projects", icon: FolderKanban },
  { href: "/time-tracker/project-types?workspace=invoices", label: "Project Types", icon: FolderKanban },
  { href: "/settings", label: "Settings", icon: Settings },
];
const TRACKER_NAV = [
  { href: "/time-tracker", label: "Dashboard", icon: LayoutDashboard },
  { href: "/clients?workspace=tracker", label: "Clients", icon: Users },
  { href: "/time-tracker/projects", label: "Projects", icon: FolderKanban },
  { href: "/time-tracker/project-types", label: "Project Types", icon: FolderKanban },
  { href: "/settings?workspace=tracker", label: "Settings", icon: Settings },
];

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isTracker = searchParams.get("workspace") === "tracker" ||
    (searchParams.get("workspace") !== "invoices" && pathname.startsWith("/time-tracker"));
  const currentPath = pathname.replace(/\/+$/, "") || "/";
  const nav = isTracker ? TRACKER_NAV : NAV;
  return (
    <nav className="flex flex-col gap-1" aria-label={isTracker ? "Time tracking navigation" : "Main navigation"}>
      {nav.map((item) => {
        const hrefPath = item.href.split("?")[0];
        const active = currentPath === hrefPath || (hrefPath !== "/time-tracker" && hrefPath !== "/dashboard" && currentPath.startsWith(`${hrefPath}/`));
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
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isTracker = searchParams.get("workspace") === "tracker" ||
    (searchParams.get("workspace") !== "invoices" && pathname.startsWith("/time-tracker"));
  const [avatar, setAvatar] = useState<string | null>(null);
  const loadAvatar = useCallback(() => {
    if (!user) {
      setAvatar(null);
      return;
    }
    void getProfile(user.id).then((profile) => setAvatar(profile.avatar_url));
  }, [user]);

  useEffect(() => {
    loadAvatar();
    return onDataChange(loadAvatar);
  }, [loadAvatar]);

  return (
    <div className="flex h-full flex-col">
      <div className="px-3 pb-4 pt-2">
        <Link href={isTracker ? "/time-tracker" : "/dashboard"} onClick={onNavigate} aria-label={isTracker ? "Time Tracker dashboard" : "Invoices Master dashboard"}>
          <Logo showTagline />
        </Link>
      </div>

        <div className="px-2 pb-4">
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5">
            <p className="text-xs font-semibold">{isTracker ? "Time tracking" : "Invoice workspace"}</p>
            <p className="mt-0.5 text-2xs text-muted-foreground">
              {isTracker ? "Track work across your projects" : "Invoices, clients & projects"}
            </p>
          </div>
        </div>

      <div className="px-2">
        <NavLinks onNavigate={onNavigate} />
      </div>

      <div className="mt-auto space-y-3 px-3 pt-6">
        <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-card/60 p-2">
          {avatar ? (
            <img src={avatar} alt="Profile" className="h-7 w-7 shrink-0 rounded-full object-cover" />
          ) : (
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-2xs font-bold text-foreground dark:text-primary">
              {initials}
            </div>
          )}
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

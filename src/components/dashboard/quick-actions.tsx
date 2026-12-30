import Link from "next/link";
import { FilePlus2, UserPlus, Wallet, ListChecks } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

const ACTIONS = [
  {
    href: "/invoices/new",
    label: "Create invoice",
    description: "Start a new invoice",
    icon: FilePlus2,
  },
  {
    href: "/clients?new=1",
    label: "Add client",
    description: "Grow your client list",
    icon: UserPlus,
  },
  {
    href: "/payments?new=1",
    label: "Record payment",
    description: "Log money received",
    icon: Wallet,
  },
  {
    href: "/invoices",
    label: "All invoices",
    description: "Browse every invoice",
    icon: ListChecks,
  },
];

export function QuickActions() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick actions</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        {ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.href}
              href={action.href}
              className={cn(
                "group flex items-center gap-3 rounded-lg border border-border/70 px-3 py-2.5 transition-colors",
                "hover:border-primary/40 hover:bg-primary/5",
              )}
            >
              <span className="rounded-lg bg-primary/15 p-2 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{action.label}</span>
                <span className="block text-xs text-muted-foreground">{action.description}</span>
              </span>
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}

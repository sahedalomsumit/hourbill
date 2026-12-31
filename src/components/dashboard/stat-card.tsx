import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "default",
  loading,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  hint?: string;
  tone?: "default" | "success" | "warning" | "danger" | "brand";
  loading?: boolean;
}) {
  const toneClass = {
    default: "bg-muted text-muted-foreground",
    success: "bg-success/12 text-success",
    warning: "bg-warning/12 text-warning",
    danger: "bg-destructive/12 text-destructive",
    brand: "bg-primary/15 text-primary",
  }[tone];

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-1.5 sm:gap-3">
        <p className="min-w-0 text-[10px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground sm:text-xs">
          {label}
        </p>
        <span className={cn("shrink-0 rounded-lg p-1 sm:p-2", toneClass)}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-28" />
      ) : (
        <p className="mt-2 break-words text-lg font-bold leading-tight tracking-tight tabular-nums sm:text-2xl">
          {value}
        </p>
      )}
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </Card>
  );
}

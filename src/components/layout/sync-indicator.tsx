"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  CheckCircle2,
  Loader2,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/skeleton";
import { useSync } from "@/components/providers/sync-provider";
import { listConflicts, resolveConflict, type SyncConflict } from "@/lib/offline/sync";
import { formatDateTime } from "@/lib/utils/dates";

export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const { state, online, syncNow, canSync, localMode, configured } = useSync();
  const [open, setOpen] = useState(false);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [busy, setBusy] = useState(false);

  const loadConflicts = async () => setConflicts(await listConflicts());

  useEffect(() => {
    if (open) void loadConflicts();
  }, [open, state.pendingCount]);

  if (!configured || localMode) {
    return (
      <Badge
        variant="neutral"
        className="gap-1.5 py-1 normal-case tracking-normal"
        title="Appwrite is not configured, so data is stored only in this browser."
      >
        <CloudOff className="h-3.5 w-3.5" />
        <span className={compact ? "hidden sm:inline" : undefined}>
          {compact ? "Local" : "Local only"}
        </span>
        {compact ? <span className="sr-only sm:hidden">Local only</span> : null}
      </Badge>
    );
  }

  const visual = !online
    ? { icon: WifiOff, label: "Offline", tone: "warning" as const }
    : state.status === "syncing"
      ? { icon: Loader2, label: "Syncing", tone: "info" as const }
      : state.status === "error"
        ? { icon: AlertTriangle, label: "Sync failed", tone: "danger" as const }
        : state.pendingCount > 0
          ? { icon: Cloud, label: `${state.pendingCount} pending`, tone: "warning" as const }
          : { icon: CheckCircle2, label: "Synced", tone: "success" as const };

  const Icon = visual.icon;

  const handleSyncNow = async () => {
    setBusy(true);
    try {
      const report = await syncNow();
      await loadConflicts();
      if (report?.ok) {
        toast.success("Sync finished");
      } else {
        toast.error(report?.error ?? "Sync failed");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sync failed");
    } finally {
      setBusy(false);
    }
  };

  const handleResolve = async (id: string, strategy: "local" | "remote") => {
    await resolveConflict(id, strategy);
    await loadConflicts();
    toast.success(strategy === "local" ? "Kept your local version" : "Applied the server version");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-2xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
        aria-label={`Sync status: ${visual.label}`}
      >
        <Icon
          className={`h-3.5 w-3.5 ${
            visual.tone === "success"
              ? "text-success"
              : visual.tone === "warning"
                ? "text-warning"
                : visual.tone === "danger"
                  ? "text-destructive"
                  : "text-info"
          } ${visual.icon === Loader2 ? "animate-spin" : ""}`}
        />
        {compact ? <span className="hidden sm:inline">{visual.label}</span> : visual.label}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Sync status</DialogTitle>
            <DialogDescription>
              Your workspace is saved locally first, then synchronized with Appwrite.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <Row label="Connection" value={online ? "Online" : "Offline"} />
            <Row label="Pending changes" value={String(state.pendingCount)} />
            <Row label="Last successful sync" value={formatDateTime(state.lastSyncedAt)} />
            {state.lastError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                {state.lastError}
              </div>
            ) : null}

            {conflicts.length > 0 ? (
              <div className="space-y-3">
                <Separator />
                <p className="text-sm font-semibold">Conflicts needing review</p>
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    className="space-y-2 rounded-lg border border-warning/40 bg-warning/5 p-3"
                  >
                    <p className="text-sm font-medium">
                      {conflict.entity.replace("_", " ")} — {conflict.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Edited locally {formatDateTime(conflict.local_updated_at)} and on another
                      device {formatDateTime(conflict.remote_updated_at)}.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleResolve(conflict.id, "local")}
                      >
                        Keep my version
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleResolve(conflict.id, "remote")}
                      >
                        Use server version
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button onClick={handleSyncNow} disabled={!canSync || busy} loading={busy}>
              <RefreshCw className="h-4 w-4" />
              Sync now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

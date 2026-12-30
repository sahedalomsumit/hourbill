"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Cloud,
  Database,
  Download,
  LogOut,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/skeleton";
import {
  AppearanceSettingsForm,
  EmailSettingsForm,
  InvoiceSettingsForm,
  PaymentSettingsForm,
  ProfileSettingsForm,
} from "@/components/settings/settings-forms";
import { useAuth } from "@/components/providers/auth-provider";
import { useSync } from "@/components/providers/sync-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import {
  getDataCounts,
  getProfile,
  getSettings,
  listEmailLogs,
  listInvoices,
  listPayments,
  listClients,
} from "@/lib/offline/repo";
import { clearDatabase } from "@/lib/offline/db";
import { listConflicts, resolveConflict, type SyncConflict } from "@/lib/offline/sync";
import { loadSampleData } from "@/lib/sample-data";
import { formatDateTime } from "@/lib/utils/dates";
import { downloadCsv } from "@/lib/utils/csv";
import { APPWRITE_CONFIGURED } from "@/lib/constants";
import type { Profile, UserSettings } from "@/types/db";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Data {
  profile: Profile | null;
  settings: UserSettings | null;
  counts: { clients: number; invoices: number; payments: number };
}

function DataSettings() {
  const { user, signOut, localMode } = useAuth();
  const { state, syncNow, canSync, online } = useSync();
  const [counts, setCounts] = useState({ clients: 0, invoices: 0, payments: 0 });
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [clearing, setClearing] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const refresh = async () => {
    if (!user) return;
    setCounts(await getDataCounts(user.id));
    setConflicts(await listConflicts());
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, state.pendingCount]);

  const exportBackup = async () => {
    if (!user) return;
    const [clients, invoices, payments, emailLogs, profile, settings] = await Promise.all([
      listClients(user.id, { includeArchived: true }),
      listInvoices(user.id, { includeArchived: true }),
      listPayments(user.id),
      listEmailLogs(user.id),
      getProfile(user.id),
      getSettings(user.id),
    ]);
    const backup = {
      exported_at: new Date().toISOString(),
      app: "Invoices Master",
      profile,
      settings,
      clients,
      invoices,
      payments,
      email_logs: emailLogs,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `invoices-master-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Backup downloaded");
  };

  const exportAllCsv = async () => {
    if (!user) return;
    const [clients, invoices] = await Promise.all([
      listClients(user.id, { includeArchived: true }),
      listInvoices(user.id, { includeArchived: true }),
    ]);
    downloadCsv("clients.csv", [
      ["Name", "Company", "Email", "Phone", "City", "Country", "VAT"],
      ...clients.map((client) => [
        client.name,
        client.company_name,
        client.email,
        client.phone,
        client.city,
        client.country,
        client.vat_number,
      ]),
    ]);
    downloadCsv("invoices.csv", [
      ["Number", "Issue date", "Due date", "Status", "Total", "Paid", "Balance", "Items"],
      ...invoices.map((invoice) => [
        invoice.invoice_number,
        invoice.issue_date,
        invoice.due_date,
        invoice.status,
        invoice.total,
        invoice.amount_paid,
        invoice.balance_due,
        invoice.items.map((item) => `${item.description} (${item.quantity} ${item.unit})`).join("; "),
      ]),
    ]);
    toast.success("CSV files downloaded");
  };

  const handleSeed = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const result = await loadSampleData(user.id);
      await refresh();
      toast.success(`${result.invoices} sample invoices created — edit or delete them freely`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add sample data");
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Storage & sync</CardTitle>
          <CardDescription>
            Everything is written to this device first, then synchronized with Appwrite.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "Clients", value: counts.clients },
              { label: "Invoices", value: counts.invoices },
              { label: "Payments", value: counts.payments },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="text-xl font-bold tabular-nums">{item.value}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Connection</span>
              <Badge variant={online ? "success" : "warning"}>{online ? "Online" : "Offline"}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Cloud sync</span>
              <Badge variant={localMode ? "neutral" : canSync ? "brand" : "warning"}>
                {localMode ? "Local mode" : canSync ? "Configured" : "Not configured"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Pending changes</span>
              <span className="font-medium tabular-nums">{state.pendingCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Last successful sync</span>
              <span className="font-medium">{formatDateTime(state.lastSyncedAt)}</span>
            </div>
            {state.lastError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
                {state.lastError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!canSync || !online}
              onClick={async () => {
                await syncNow();
                await refresh();
                toast.success("Sync finished");
              }}
            >
              <RefreshCw className="h-4 w-4" /> Sync now
            </Button>
            <Button variant="outline" size="sm" onClick={exportBackup}>
              <Download className="h-4 w-4" /> JSON backup
            </Button>
            <Button variant="outline" size="sm" onClick={exportAllCsv}>
              <Upload className="h-4 w-4" /> Export CSV
            </Button>
          </div>

          {!APPWRITE_CONFIGURED ? (
            <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-xs text-muted-foreground">
              Appwrite is not configured. Add <code>NEXT_PUBLIC_APPWRITE_ENDPOINT</code>,{" "}
              <code>NEXT_PUBLIC_APPWRITE_PROJECT_ID</code> and <code>APPWRITE_API_KEY</code> to your
              environment to enable secure login, multi-device sync and email sending.
            </div>
          ) : null}
        </CardContent>
      </Card>

      {conflicts.length > 0 ? (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-warning" /> Conflicts to review
            </CardTitle>
            <CardDescription>
              The same record changed here and on another device. Nothing is overwritten until you
              choose.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {conflicts.map((conflict) => (
              <div
                key={conflict.id}
                className="flex flex-col gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm">
                  <p className="font-medium capitalize">
                    {conflict.entity.replace(/_/g, " ")} — {conflict.label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Local {formatDateTime(conflict.local_updated_at)} · Server{" "}
                    {formatDateTime(conflict.remote_updated_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await resolveConflict(conflict.id, "local");
                      await refresh();
                      toast.success("Kept your local version");
                    }}
                  >
                    Keep mine
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await resolveConflict(conflict.id, "remote");
                      await refresh();
                      toast.success("Applied the server version");
                    }}
                  >
                    Use server
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Sample data</CardTitle>
          <CardDescription>
            Explore the app with a few realistic clients and invoices. Nothing is added automatically
            — sample records are ordinary data you can edit or delete.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={handleSeed} loading={seeding}>
            <Sparkles className="h-4 w-4" /> Load sample data
          </Button>
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-destructive">Danger zone</CardTitle>
          <CardDescription>
            Wipes the local database on this device. Download a backup first. Cloud data is not
            deleted.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="destructive" onClick={() => setClearing(true)}>
            <Trash2 className="h-4 w-4" /> Clear local data
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await signOut();
              window.location.href = "/login";
            }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </CardContent>
      </Card>

      <AlertDialog open={clearing} onOpenChange={setClearing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all local data?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes every client, invoice, payment and setting stored in this browser. Unsent
              changes are lost. Cloud data can be restored by syncing again afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              destructive
              onClick={async () => {
                await clearDatabase();
                window.location.reload();
              }}
            >
              Clear everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SettingsContent() {
  const { user } = useAuth();
  const params = useSearchParams();
  const { data, loading } = useLocalQuery<Data>(
    async () => {
      if (!user) return { profile: null, settings: null, counts: { clients: 0, invoices: 0, payments: 0 } };
      const [profile, settings, counts] = await Promise.all([
        getProfile(user.id),
        getSettings(user.id),
        getDataCounts(user.id),
      ]);
      return { profile, settings, counts };
    },
    [user?.id],
    { profile: null, settings: null, counts: { clients: 0, invoices: 0, payments: 0 } },
  );

  const initialTab = params.get("tab") ?? "profile";

  if (loading || !data.profile || !data.settings) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Your profile, invoice defaults, payment details, email templates and theme."
      />

      <Tabs defaultValue={initialTab}>
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="profile">Profile & business</TabsTrigger>
          <TabsTrigger value="invoicing">Invoicing</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="email">Email</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="data">Data & sync</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfileSettingsForm profile={data.profile} />
        </TabsContent>
        <TabsContent value="invoicing">
          <InvoiceSettingsForm settings={data.settings} />
        </TabsContent>
        <TabsContent value="payments">
          <PaymentSettingsForm settings={data.settings} />
        </TabsContent>
        <TabsContent value="email">
          <EmailSettingsForm settings={data.settings} />
        </TabsContent>
        <TabsContent value="appearance">
          <AppearanceSettingsForm settings={data.settings} />
        </TabsContent>
        <TabsContent value="data">
          <DataSettings />
        </TabsContent>
      </Tabs>

      <Separator className="my-8" />
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Database className="h-3.5 w-3.5" />
        Invoices Master — Invoices Made Simple. Data stored locally in IndexedDB, synchronized with
        Appwrite when configured.
        <Badge variant="neutral" className="ml-auto gap-1">
          <Cloud className="h-3 w-3" /> {APPWRITE_CONFIGURED ? "Appwrite connected" : "Local mode"}
        </Badge>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <SettingsContent />
    </Suspense>
  );
}

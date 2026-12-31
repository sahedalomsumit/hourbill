"use client";

import {
  AlertTriangle,
  CalendarClock,
  FileText,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
  Coins,
} from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { getSettings, listClients, listEmailLogs, listInvoices, listPayments } from "@/lib/offline/repo";
import { summarise, monthlySeries, yearlySeries, revenueByClient, statusDistribution } from "@/lib/reports/stats";
import { StatCard } from "@/components/dashboard/stat-card";
import { ClientRevenueChart, PaidRatio, RevenueChart, StatusChart } from "@/components/dashboard/charts";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { formatCurrency } from "@/lib/utils/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import type { Client, EmailLog, InvoiceWithItems, Payment, UserSettings } from "@/types/db";

interface DashboardData {
  invoices: InvoiceWithItems[];
  clients: Client[];
  payments: Payment[];
  emails: EmailLog[];
  settings: UserSettings | null;
}

const initial: DashboardData = { invoices: [], clients: [], payments: [], emails: [], settings: null };

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading } = useLocalQuery<DashboardData>(
    async () => {
      if (!user) return initial;
      const [invoices, clients, payments, emails, settings] = await Promise.all([
        listInvoices(user.id, { includeArchived: false }),
        listClients(user.id, { includeArchived: true }),
        listPayments(user.id),
        listEmailLogs(user.id),
        getSettings(user.id),
      ]);
      return { invoices, clients, payments, emails, settings };
    },
    [user?.id],
    initial,
  );

  const currency = data.settings?.default_currency ?? "EUR";
  const summary = summarise(data.invoices, data.clients, data.payments);
  const monthly = monthlySeries(data.invoices, data.payments, 12);
  const yearly = yearlySeries(data.invoices, data.payments, 5);
  const clientRevenue = revenueByClient(data.invoices, data.clients);
  const statuses = statusDistribution(data.invoices);

  const firstName = user?.email?.split("@")[0] || "there";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-primary">
            Time tracking and invoicing, together.
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
          <p className="text-sm text-muted-foreground">
            Here is how your freelance business is doing right now.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild>
            <Link href="/invoices/new">
              <FileText className="h-4 w-4" />
              Create invoice
            </Link>
          </Button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={loading} label="Total invoices" value={String(summary.invoiceCount)} icon={FileText} tone="brand" />
        <StatCard
          loading={loading}
          label="Invoiced"
          value={formatCurrency(summary.invoiced, currency)}
          icon={Receipt}
          hint="Issued invoices only"
        />
        <StatCard
          loading={loading}
          label="Paid"
          value={formatCurrency(summary.paid, currency)}
          icon={Wallet}
          tone="success"
          hint="Payments received"
        />
        <StatCard
          loading={loading}
          label="Outstanding"
          value={formatCurrency(summary.outstanding, currency)}
          icon={CalendarClock}
          tone={summary.outstanding > 0 ? "warning" : "default"}
          hint="Still to be collected"
        />
        <StatCard
          loading={loading}
          label="Overdue"
          value={`${summary.overdueCount}`}
          icon={AlertTriangle}
          tone={summary.overdueCount > 0 ? "danger" : "default"}
          hint={formatCurrency(summary.overdueAmount, currency)}
        />
        <StatCard loading={loading} label="Clients" value={String(summary.clientCount)} icon={Users} />
        <StatCard
          loading={loading}
          label="Revenue this month"
          value={formatCurrency(summary.revenueThisMonth, currency)}
          icon={Coins}
          tone="success"
        />
        <StatCard
          loading={loading}
          label="Revenue this year"
          value={formatCurrency(summary.revenueThisYear, currency)}
          icon={TrendingUp}
          tone="brand"
        />
      </section>

      {!loading && data.invoices.length === 0 && data.clients.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={FileText}
              title={`Welcome, ${firstName}`}
              description="Start by adding your first client, then create an invoice. Everything you add is saved locally and synced to your workspace."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button asChild>
                    <Link href="/clients?new=1">Add your first client</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/settings?tab=data">Load sample data</Link>
                  </Button>
                </div>
              }
              className="border-0 bg-transparent py-14"
            />
          </CardContent>
        </Card>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-3">
        {loading ? (
          <Card className="col-span-full xl:col-span-2">
            <CardHeader>
              <CardTitle>Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full" />
            </CardContent>
          </Card>
        ) : (
          <RevenueChart monthly={monthly} yearly={yearly} currency={currency} />
        )}
        {loading ? (
          <Card>
            <CardContent className="p-6">
              <Skeleton className="h-56 w-full" />
            </CardContent>
          </Card>
        ) : (
          <StatusChart data={statuses} currency={currency} />
        )}
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        {loading ? (
          <Card className="col-span-full xl:col-span-2">
            <CardContent className="p-6">
              <Skeleton className="h-56 w-full" />
            </CardContent>
          </Card>
        ) : (
          <>
            <ClientRevenueChart data={clientRevenue} currency={currency} />
            <PaidRatio
              invoiced={summary.invoiced}
              paid={summary.paid}
              currency={currency}
            />
          </>
        )}
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <RecentActivity
          invoices={data.invoices}
          payments={data.payments}
          clients={data.clients}
          emails={data.emails}
        />
        <QuickActions />
      </section>
    </div>
  );
}

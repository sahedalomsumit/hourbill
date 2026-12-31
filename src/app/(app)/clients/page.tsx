"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowUpDown,
  Mail,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AvatarInitial } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import {
  deleteClient,
  listClients,
  listInvoices,
  listPayments,
} from "@/lib/offline/repo";
import { clientMetrics } from "@/lib/reports/stats";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/dates";
import type { Client, InvoiceWithItems, Payment } from "@/types/db";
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
  clients: Client[];
  invoices: InvoiceWithItems[];
  payments: Payment[];
}

export default function ClientsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"name" | "newest" | "outstanding">("name");
  const [dialogOpen, setDialogOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState<Client | null>(null);

  const { data, loading } = useLocalQuery<Data>(
    async () => {
      if (!user) return { clients: [], invoices: [], payments: [] };
      const [clients, invoices, payments] = await Promise.all([
        listClients(user.id),
        listInvoices(user.id),
        listPayments(user.id),
      ]);
      return { clients, invoices, payments };
    },
    [user?.id],
    { clients: [], invoices: [], payments: [] },
  );

  const currency = "EUR";

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = data.clients.filter((client) => {
      if (!query) return true;
      return [client.name, client.company_name, client.email, client.city, client.country]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
    const withMetrics = filtered.map((client) => ({
      client,
      metrics: clientMetrics(client.id, data.invoices, data.payments),
    }));
    withMetrics.sort((a, b) => {
      if (sort === "newest") return b.client.created_at.localeCompare(a.client.created_at);
      if (sort === "outstanding") return b.metrics.outstanding - a.metrics.outstanding;
      return (a.client.name || a.client.company_name).localeCompare(
        b.client.name || b.client.company_name,
      );
    });
    return { withMetrics, filtered: withMetrics.map((row) => row.client) };
  }, [data, search, sort]);

  const handleDelete = async () => {
    if (!deleting) return;
    const result = await deleteClient(deleting.id);
    if (!result.ok) {
      toast.error(result.reason ?? "Could not delete client");
    } else {
      toast.success("Client deleted");
    }
    setDeleting(null);
  };

  const closeDialog = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setEditing(null);
      if (params.get("new")) router.replace("/clients");
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Relationships"
        title="Clients"
        description="Manage the people and companies you invoice."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add client
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, company, email or city…"
                aria-label="Search clients"
                className="pl-8"
              />
            </div>
            <div className="flex gap-2">
              <Select
                value={sort}
                onChange={(event) => setSort(event.target.value as typeof sort)}
                aria-label="Sort clients"
                className="w-full sm:w-[160px]"
              >
                <option value="name">Sort: name</option>
                <option value="newest">Sort: newest</option>
                <option value="outstanding">Sort: outstanding</option>
              </Select>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : rows.withMetrics.length === 0 ? (
            <EmptyState
              icon={Users}
              title={search ? "No matching clients" : "No clients yet"}
              description={
                search
                  ? "Try another name, company or email address."
                  : "Add your first client to start creating invoices."
              }
              action={
                !search ? (
                  <Button
                    onClick={() => {
                      setEditing(null);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" /> Add client
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="space-y-2 sm:hidden">
                {rows.withMetrics.map(({ client, metrics }) => (
                  <div
                    key={client.id}
                    className="rounded-lg border border-border/70 bg-muted/20 p-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <AvatarInitial label={client.name || client.company_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/client?id=${client.id}`}
                          className="block truncate font-medium hover:text-primary"
                        >
                          {client.name || client.company_name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {client.company_name ? client.company_name : client.city || "—"}
                          {client.email ? ` · ${client.email}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${client.name}`}
                          onClick={() => {
                            setEditing(client);
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${client.name}`}
                          onClick={() => setDeleting(client)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-md bg-background/60 px-3 py-2 text-xs">
                      <div>
                        <p className="text-muted-foreground">Invoiced</p>
                        <p className="mt-0.5 font-semibold tabular-nums">
                          {formatCurrency(metrics.totalInvoiced, currency)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-muted-foreground">Outstanding</p>
                        <p
                          className={`mt-0.5 font-semibold tabular-nums ${
                            metrics.outstanding > 0 ? "text-warning" : "text-muted-foreground"
                          }`}
                        >
                          {formatCurrency(metrics.outstanding, currency)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead className="hidden md:table-cell">Contact</TableHead>
                  <TableHead className="hidden lg:table-cell">Last invoice</TableHead>
                  <TableHead className="text-right">Invoiced</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead className="w-[100px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.withMetrics.map(({ client, metrics }) => (
                  <TableRow key={client.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <AvatarInitial label={client.name || client.company_name} size="sm" />
                        <div className="min-w-0">
                          <Link
                            href={`/client?id=${client.id}`}
                            className="block truncate font-medium hover:text-primary"
                          >
                            {client.name || client.company_name}
                          </Link>
                          <span className="text-xs text-muted-foreground">
                            {client.company_name ? client.company_name : client.city || "—"}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="text-xs">
                        {client.email ? (
                          <span className="flex items-center gap-1.5 text-muted-foreground">
                            <Mail className="h-3 w-3" /> {client.email}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">No email</span>
                        )}
                        <span className="text-muted-foreground">
                          {metrics.invoiceCount} invoice{metrics.invoiceCount === 1 ? "" : "s"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                      {metrics.lastInvoiceDate ? formatDate(metrics.lastInvoiceDate) : "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(metrics.totalInvoiced, currency)}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium tabular-nums">
                      <span className={metrics.outstanding > 0 ? "text-warning" : "text-muted-foreground"}>
                        {formatCurrency(metrics.outstanding, currency)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${client.name}`}
                          onClick={() => {
                            setEditing(client);
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${client.name}`}
                          onClick={() => setDeleting(client)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
              </div>
            </>
          )}
          {!loading && rows.withMetrics.length > 0 ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowUpDown className="h-3 w-3" /> {rows.withMetrics.length} client
              {rows.withMetrics.length === 1 ? "" : "s"} shown
            </p>
          ) : null}
        </CardContent>
      </Card>

      <ClientFormDialog open={dialogOpen} onOpenChange={closeDialog} client={editing} />

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this client?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `${deleting.name || deleting.company_name}` : "This client"} and all of
              their invoices, payments and history will be removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction destructive onClick={() => void handleDelete()}>
              Delete client
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

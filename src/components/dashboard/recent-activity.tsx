"use client";

import Link from "next/link";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate, relativeTime } from "@/lib/utils/dates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { AvatarInitial } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { effectiveStatus, INVOICE_STATUS_LABELS, statusTone } from "@/lib/invoices/status";
import type { Client, EmailLog, Invoice, Payment } from "@/types/db";
import { FileText, Mail, Users, Wallet } from "lucide-react";

function clientName(clients: Client[], id: string): string {
  const client = clients.find((c) => c.id === id);
  return client?.company_name || client?.name || "Unknown client";
}

export function RecentActivity({
  invoices,
  payments,
  clients,
  emails,
}: {
  invoices: Invoice[];
  payments: Payment[];
  clients: Client[];
  emails: EmailLog[];
}) {
  const recentInvoices = [...invoices]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);
  const recentPayments = [...payments]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);
  const recentClients = [...clients]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);
  const recentEmails = [...emails]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);

  return (
    <Card className="col-span-full xl:col-span-2">
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="invoices">
          <TabsList>
            <TabsTrigger value="invoices">Invoices</TabsTrigger>
            <TabsTrigger value="payments">Payments</TabsTrigger>
            <TabsTrigger value="clients">Clients</TabsTrigger>
            <TabsTrigger value="emails">Emails</TabsTrigger>
          </TabsList>

          <TabsContent value="invoices" className="mt-4">
            {recentInvoices.length === 0 ? (
              <EmptyState icon={FileText} title="No invoices yet" className="border-0 bg-transparent" />
            ) : (
              <ul className="divide-y divide-border/70">
                {recentInvoices.map((invoice) => {
                  const status = effectiveStatus(invoice);
                  return (
                    <li key={invoice.id} className="flex items-center gap-3 py-2.5">
                      <AvatarInitial label={clientName(clients, invoice.client_id)} />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/invoice?id=${invoice.id}`}
                          className="truncate text-sm font-medium hover:text-primary"
                        >
                          {invoice.invoice_number} · {clientName(clients, invoice.client_id)}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(invoice.issue_date)} · {relativeTime(invoice.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums">
                          {formatCurrency(invoice.total, invoice.currency)}
                        </p>
                        <Badge variant={statusTone(status)} className="mt-0.5">
                          {INVOICE_STATUS_LABELS[status]}
                        </Badge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="payments" className="mt-4">
            {recentPayments.length === 0 ? (
              <EmptyState icon={Wallet} title="No payments recorded" className="border-0 bg-transparent" />
            ) : (
              <ul className="divide-y divide-border/70">
                {recentPayments.map((payment) => (
                  <li key={payment.id} className="flex items-center gap-3 py-2.5">
                    <AvatarInitial label={clientName(clients, payment.client_id)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        Payment from {clientName(clients, payment.client_id)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(payment.payment_date)} · {relativeTime(payment.created_at)}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-success tabular-nums">
                      +{formatCurrency(payment.amount, payment.currency)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="clients" className="mt-4">
            {recentClients.length === 0 ? (
              <EmptyState icon={Users} title="No clients yet" className="border-0 bg-transparent" />
            ) : (
              <ul className="divide-y divide-border/70">
                {recentClients.map((client) => (
                  <li key={client.id} className="flex items-center gap-3 py-2.5">
                    <AvatarInitial label={client.company_name || client.name} />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/client?id=${client.id}`}
                        className="truncate text-sm font-medium hover:text-primary"
                      >
                        {client.company_name || client.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {client.email || client.country || "No contact details"}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {relativeTime(client.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="emails" className="mt-4">
            {recentEmails.length === 0 ? (
              <EmptyState icon={Mail} title="No emails sent yet" className="border-0 bg-transparent" />
            ) : (
              <ul className="divide-y divide-border/70">
                {recentEmails.map((email) => (
                  <li key={email.id} className="flex items-center gap-3 py-2.5">
                    <div className="rounded-full bg-primary/15 p-2 text-primary">
                      <Mail className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{email.subject}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {email.to_email} · {relativeTime(email.created_at)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        email.status === "failed"
                          ? "danger"
                          : email.status === "bounced"
                            ? "warning"
                            : email.status === "delivered"
                              ? "success"
                              : "info"
                      }
                    >
                      {email.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

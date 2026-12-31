"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceForm } from "@/components/invoices/invoice-form";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { getInvoice } from "@/lib/offline/repo";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { InvoiceWithItems } from "@/types/db";

function EditInvoicePageContent() {
  const id = useSearchParams().get("id") ?? "";
  const { user } = useAuth();
  const { data, loading } = useLocalQuery<InvoiceWithItems | null>(
    async () => (user ? getInvoice(id) : null),
    [user?.id, id],
    null,
  );

  if (loading) return <Skeleton className="h-[600px] w-full" />;

  if (!data) {
    return (
      <Card>
        <CardContent className="space-y-3 py-16 text-center">
          <p className="font-semibold">Invoice not found</p>
          <Button asChild>
            <Link href="/invoices">Back to invoices</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (data.status !== "draft") {
    return (
      <div>
        <PageHeader title={`Edit ${data.invoice_number}`} />
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="rounded-full bg-warning/15 p-3 text-warning">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <p className="font-semibold">Issued invoices are locked</p>
            <p className="max-w-md text-sm text-muted-foreground">
              {data.invoice_number} has already been issued. Its number and financial record are
              preserved for your audit trail. Duplicate it to make a new invoice, or cancel it and
              create a replacement.
            </p>
            <div className="flex gap-2">
              <Button asChild>
                <Link href={`/invoice?id=${data.id}`}>View invoice</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/invoices">All invoices</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Draft"
        title={`Edit ${data.invoice_number}`}
        description="Drafts can be changed freely. The invoice number is reserved and never reused."
      />
      <InvoiceForm invoice={data} />
    </div>
  );
}
/**
 * Detail pages live on query strings (?id=…) because the app is exported as
 * static HTML — there is no server to render a dynamic route segment.
 */
export default function EditInvoicePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
      <EditInvoicePageContent />
    </Suspense>
  );
}
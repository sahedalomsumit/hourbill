"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceForm } from "@/components/invoices/invoice-form";
import { Skeleton } from "@/components/ui/skeleton";

function NewInvoiceContent() {
  const params = useSearchParams();
  const presetClientId = params.get("client") ?? undefined;
  return (
    <div>
      <PageHeader
        eyebrow="New invoice"
        title="Create invoice"
        description="Add line items, choose the VAT treatment and save. Drafts stay out of your revenue totals until issued."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <InvoiceForm presetClientId={presetClientId} />
      </Suspense>
    </div>
  );
}

export default function NewInvoicePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <NewInvoiceContent />
    </Suspense>
  );
}

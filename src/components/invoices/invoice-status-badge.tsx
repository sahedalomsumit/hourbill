import { Badge } from "@/components/ui/badge";
import { effectiveStatus, INVOICE_STATUS_LABELS, statusTone } from "@/lib/invoices/status";
import type { Invoice } from "@/types/db";

export function InvoiceStatusBadge({
  invoice,
  className,
}: {
  invoice: Pick<Invoice, "status" | "due_date" | "balance_due" | "total" | "amount_paid">;
  className?: string;
}) {
  const status = effectiveStatus(invoice);
  return (
    <Badge variant={statusTone(status)} className={className}>
      {INVOICE_STATUS_LABELS[status]}
    </Badge>
  );
}

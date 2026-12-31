"use client";

import { InvoiceDocument } from "@/components/invoices/invoice-document";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Client, Invoice, InvoiceItem, Profile, UserSettings } from "@/types/db";

export interface InvoicePreviewBundle {
  invoice: Invoice;
  items: InvoiceItem[];
  client: Client;
  profile: Profile;
  settings: UserSettings;
}

export function InvoicePreviewDialog({
  open,
  onOpenChange,
  bundle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bundle: InvoicePreviewBundle | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border/70 p-4 pr-12 sm:p-5 sm:pr-12">
          <DialogTitle>Invoice preview</DialogTitle>
          <DialogDescription>
            This is how the invoice document will look.
          </DialogDescription>
        </DialogHeader>
        {bundle ? (
          <div className="max-h-[75vh] overflow-y-auto bg-muted/30 p-4 scrollbar-thin sm:p-6">
            <InvoiceDocument
              invoice={bundle.invoice}
              items={bundle.items}
              client={bundle.client}
              profile={bundle.profile}
              settings={bundle.settings}
            />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

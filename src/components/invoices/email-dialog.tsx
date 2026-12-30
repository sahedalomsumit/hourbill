"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/components/providers/auth-provider";
import { useOnline } from "@/hooks/use-online";
import { saveEmailLog } from "@/lib/offline/repo";
import { sendInvoiceEmail } from "@/lib/appwrite/functions";
import { blobToBase64, generateInvoicePdfBlob } from "@/lib/pdf/client";
import { buildTemplateVars, fillTemplate, renderInvoiceEmail } from "@/lib/email/template";
import type { Client, InvoiceWithItems, Profile, UserSettings } from "@/types/db";

export function EmailDialog({
  open,
  onOpenChange,
  invoice,
  client,
  profile,
  settings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: InvoiceWithItems;
  client: Client;
  profile: Profile;
  settings: UserSettings;
}) {
  const { user, localMode, configured } = useAuth();
  const online = useOnline();
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  const vars = useMemo(
    () =>
      buildTemplateVars({
        clientName: client.company_name || client.name,
        invoiceNumber: invoice.invoice_number,
        issueDate: invoice.issue_date,
        dueDate: invoice.due_date,
        total: invoice.total,
        currency: invoice.currency,
        businessName: profile.business_name || profile.full_name,
        businessType: profile.business_type,
        senderName: settings.email_sender_name || profile.full_name,
        website: profile.website,
        paymentInstructions: settings.payment_instructions,
      }),
    [client, invoice, profile, settings],
  );

  useEffect(() => {
    if (!open) return;
    setTo(client.email ?? "");
    setSubject(fillTemplate(settings.email_default_subject, vars));
    setBody(fillTemplate(settings.email_default_body, vars));
  }, [open, client.email, settings.email_default_subject, settings.email_default_body, vars]);

  const preview = useMemo(
    () =>
      renderInvoiceEmail({
        subject,
        bodyText: body,
        vars,
        invoiceNumber: invoice.invoice_number,
        issueDate: invoice.issue_date,
        dueDate: invoice.due_date,
        total: vars.total,
        clientName: client.company_name || client.name,
        businessName: profile.business_name || profile.full_name,
        senderName: settings.email_sender_name || profile.full_name,
        senderEmail: settings.email_sender_email || profile.email,
        website: profile.website,
      }),
    [subject, body, vars, invoice, client, profile, settings],
  );

  const blockedReason = !configured || localMode
    ? "Email sending needs a signed-in Appwrite session. Configure Appwrite to enable it."
    : !online
      ? "You are offline. Connect to the internet to send this invoice."
      : !client.email
        ? "This client has no email address yet."
        : null;

  const handleSend = async () => {
    if (!user) return;
    setSending(true);
    try {
      // The PDF is produced in the browser and handed to the email function,
      // so no server needs to re-render it.
      const blob = await generateInvoicePdfBlob({ invoice, client, profile, settings });
      const attachmentBase64 = await blobToBase64(blob);
      const result = await sendInvoiceEmail({
        invoiceId: invoice.id,
        to,
        subject,
        body,
        html: preview.html,
        attachmentName: `invoice-${invoice.invoice_number.replace(/[^\w.-]+/g, "-")}.pdf`,
        attachmentBase64,
      });
      if (!result.ok) {
        toast.error(result.error ?? "The email could not be sent");
        return;
      }
      await saveEmailLog({
        id: result.logId,
        user_id: user.id,
        invoice_id: invoice.id,
        to_email: to,
        subject,
        body,
        status: "sent",
        provider_id: result.providerId ?? null,
        error: null,
        delivered_at: null,
      });
      toast.success("Invoice sent");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The email could not be sent");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Email invoice {invoice.invoice_number}</DialogTitle>
          <DialogDescription>
            The PDF is generated on the server and attached automatically.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="message">
          <TabsList>
            <TabsTrigger value="message">Message</TabsTrigger>
            <TabsTrigger value="preview">Preview</TabsTrigger>
          </TabsList>

          <TabsContent value="message" className="space-y-4">
            <Field label="To" htmlFor="to" required>
              <Input
                id="to"
                type="email"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                placeholder="client@example.com"
              />
            </Field>
            <Field label="Subject" htmlFor="subject" required>
              <Input
                id="subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
              />
            </Field>
            <Field label="Message" htmlFor="body" required>
              <Textarea
                id="body"
                rows={12}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                className="font-mono text-xs leading-relaxed"
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Placeholders like <code>{"{{invoice_number}}"}</code> and{" "}
              <code>{"{{total}}"}</code> are filled automatically. Edit the default template in
              Settings → Email.
            </p>
          </TabsContent>

          <TabsContent value="preview">
            <div className="overflow-hidden rounded-lg border border-border">
              <iframe
                title="Email preview"
                srcDoc={preview.html}
                className="h-[460px] w-full bg-white"
                sandbox=""
              />
            </div>
          </TabsContent>
        </Tabs>

        {blockedReason ? (
          <p className="rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-muted-foreground">
            {blockedReason}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSend} loading={sending} disabled={Boolean(blockedReason) || !to}>
            <Send className="h-4 w-4" /> Send invoice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EmailHint() {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Mail className="h-3.5 w-3.5" /> Sending requires an internet connection
    </span>
  );
}

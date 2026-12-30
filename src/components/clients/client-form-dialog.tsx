"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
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
import { clientSchema, type ClientFormValues } from "@/schemas";
import { saveClient } from "@/lib/offline/repo";
import { useAuth } from "@/components/providers/auth-provider";
import type { Client } from "@/types/db";

const EMPTY: ClientFormValues = {
  name: "",
  company_name: "",
  email: "",
  phone: "",
  address_line1: "",
  address_line2: "",
  city: "",
  postal_code: "",
  country: "",
  vat_number: "",
  website: "",
  notes: "",
};

export function ClientFormDialog({
  open,
  onOpenChange,
  client,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client | null;
  onSaved?: (client: Client) => void;
}) {
  const { user } = useAuth();
  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    if (!open) return;
    form.reset(
      client
        ? {
            name: client.name,
            company_name: client.company_name,
            email: client.email,
            phone: client.phone,
            address_line1: client.address_line1,
            address_line2: client.address_line2,
            city: client.city,
            postal_code: client.postal_code,
            country: client.country,
            vat_number: client.vat_number,
            website: client.website,
            notes: client.notes,
          }
        : EMPTY,
    );
  }, [open, client, form]);

  const onSubmit = async (values: ClientFormValues) => {
    if (!user) return;
    try {
      const saved = await saveClient(user.id, values, client ?? null);
      toast.success(client ? "Client updated" : "Client added");
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the client");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{client ? "Edit client" : "Add client"}</DialogTitle>
          <DialogDescription>
            Billing details are used on invoices and PDFs. Only the name is required.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact name" htmlFor="name" error={form.formState.errors.name?.message} required>
              <Input id="name" {...form.register("name")} placeholder="Jane Doe" />
            </Field>
            <Field label="Company name" htmlFor="company_name">
              <Input id="company_name" {...form.register("company_name")} placeholder="Acme Oy" />
            </Field>
            <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
              <Input id="email" type="email" {...form.register("email")} placeholder="jane@acme.com" />
            </Field>
            <Field label="Phone" htmlFor="phone">
              <Input id="phone" {...form.register("phone")} placeholder="+358 …" />
            </Field>
            <Field label="Address" htmlFor="address_line1" className="sm:col-span-2">
              <Input id="address_line1" {...form.register("address_line1")} placeholder="Street address" />
            </Field>
            <Field label="Address line 2" htmlFor="address_line2">
              <Input id="address_line2" {...form.register("address_line2")} placeholder="Apartment, suite (optional)" />
            </Field>
            <Field label="City" htmlFor="city">
              <Input id="city" {...form.register("city")} placeholder="Helsinki" />
            </Field>
            <Field label="Postal code" htmlFor="postal_code">
              <Input id="postal_code" {...form.register("postal_code")} placeholder="00100" />
            </Field>
            <Field label="Country" htmlFor="country">
              <Input id="country" {...form.register("country")} placeholder="Finland" />
            </Field>
            <Field label="VAT number" htmlFor="vat_number">
              <Input id="vat_number" {...form.register("vat_number")} placeholder="Optional" />
            </Field>
            <Field label="Website" htmlFor="website">
              <Input id="website" {...form.register("website")} placeholder="https://…" />
            </Field>
            <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
              <Textarea id="notes" {...form.register("notes")} rows={3} placeholder="Internal notes about this client" />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {client ? "Save changes" : "Add client"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

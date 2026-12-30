"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Logo } from "@/components/ui/logo";
import { getAppwrite } from "@/lib/appwrite/client";
import { APPWRITE_CONFIGURED } from "@/lib/constants";
import { useAuth } from "@/components/providers/auth-provider";

export default function SetupPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [form, setForm] = useState({ fullName: "", email: "", password: "", secret: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Setup failed");
        return;
      }
      setDone(true);
      const sdk = getAppwrite();
      if (sdk) {
        await sdk.account.createEmailPasswordSession(form.email.trim(), form.password);
        await refresh();
        router.replace("/dashboard");
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Setup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 py-12">
      <Logo size={40} showTagline />
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-6 shadow-card">
        <div className="space-y-1.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-bold">Create the owner account</h1>
          <p className="text-sm text-muted-foreground">
            This one-time setup creates the only account allowed into Invoices Master. Public
            registration stays disabled.
          </p>
        </div>

        {!APPWRITE_CONFIGURED ? (
          <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm text-muted-foreground">
            Appwrite is not configured yet. Add your endpoint, project ID and API key to{" "}
            <code>.env.local</code>, run <code>npm run appwrite:setup</code>, then reload this page.
          </div>
        ) : null}

        {done ? (
          <p className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
            Account created. Taking you to the dashboard…
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
            <Field label="Full name" htmlFor="fullName">
              <Input id="fullName" value={form.fullName} onChange={update("fullName")} placeholder="Sahed Alom Sumit" />
            </Field>
            <Field label="Email" htmlFor="email" required>
              <Input id="email" type="email" required value={form.email} onChange={update("email")} />
            </Field>
            <Field label="Password" htmlFor="password" hint="At least 10 characters." required>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={form.password}
                onChange={update("password")}
              />
            </Field>
            <Field
              label="Setup secret"
              htmlFor="secret"
              hint="The SETUP_SECRET value from your environment variables."
              required
            >
              <Input id="secret" type="password" required value={form.secret} onChange={update("secret")} />
            </Field>
            <Button type="submit" className="w-full" loading={loading} disabled={!APPWRITE_CONFIGURED}>
              Create owner account
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-muted-foreground">
          Already set up?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

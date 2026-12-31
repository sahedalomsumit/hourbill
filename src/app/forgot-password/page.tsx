"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { getAppwrite } from "@/lib/appwrite/client";
import { Logo } from "@/components/ui/logo";
import { BASE_PATH } from "@/lib/constants";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    const sdk = getAppwrite();
    if (!sdk) {
      setError("Password reset requires Appwrite. Configure your environment variables first.");
      setLoading(false);
      return;
    }
    try {
      await sdk.account.createRecovery(
        email.trim(),
        `${window.location.origin}${BASE_PATH}/reset-password/`,
      );
    } catch (caught) {
      setLoading(false);
      setError(
        (caught as { code?: number }).code === 429
          ? "Too many reset requests. Try again in a few minutes."
          : "Could not send the reset link. Check the address and try again.",
      );
      return;
    }
    setLoading(false);
    setSent(true);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 py-12">
      <Logo size={40} />
      <div className="w-full max-w-sm space-y-5 rounded-xl border border-border bg-card p-6 shadow-card">
        {sent ? (
          <div className="space-y-3 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Mail className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-bold">Check your inbox</h1>
            <p className="text-sm text-muted-foreground">
              If an account exists for <span className="font-medium text-foreground">{email}</span>,
              you will receive a password reset link shortly.
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">Back to sign in</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold">Reset your password</h1>
              <p className="text-sm text-muted-foreground">
                We will email you a secure link to choose a new password.
              </p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error ? (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Field label="Email" htmlFor="email" required>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </Field>
              <Button type="submit" className="w-full" loading={loading}>
                Send reset link
              </Button>
            </form>
            <Link
              href="/login"
              className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

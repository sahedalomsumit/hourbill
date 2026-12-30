"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Logo } from "@/components/ui/logo";
import { getAppwrite } from "@/lib/appwrite/client";
import { useAuth } from "@/components/providers/auth-provider";

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useAuth();
  const userId = params.get("userId") ?? "";
  const secret = params.get("secret") ?? "";
  const ready = Boolean(userId && secret);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError("Use at least 10 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    const sdk = getAppwrite();
    if (!sdk) {
      setError("Appwrite is not configured.");
      return;
    }
    setLoading(true);
    try {
      await sdk.account.updateRecovery(userId, secret, password);
    } catch (caught) {
      setLoading(false);
      setError(
        (caught as Error).message ||
          "This reset link is no longer valid. Request a new one from the sign-in page.",
      );
      return;
    }
    await refresh();
    router.replace("/dashboard");
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 py-12">
      <Logo size={40} />
      <div className="w-full max-w-sm space-y-5 rounded-xl border border-border bg-card p-6 shadow-card">
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold">Choose a new password</h1>
          <p className="text-sm text-muted-foreground">
            {ready
              ? "Enter a strong password for your workspace."
              : "Open this page from the reset link in your email."}
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Field label="New password" htmlFor="password" required>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field label="Confirm password" htmlFor="confirm" required>
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>
          <Button type="submit" className="w-full" loading={loading} disabled={!ready}>
            Update password
          </Button>
        </form>
        <Link
          href="/login"
          className="block text-center text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

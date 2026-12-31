"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { getAppwrite } from "@/lib/appwrite/client";
import { APPWRITE_CONFIGURED } from "@/lib/constants";
import { ID } from "appwrite";
import { useAuth } from "@/components/providers/auth-provider";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useAuth();
  const redirectTo = params.get("redirectTo") || "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [registering, setRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!APPWRITE_CONFIGURED) {
    return (
      <div className="space-y-4 rounded-lg border border-warning/40 bg-warning/5 p-4 text-sm">
        <p className="font-semibold text-foreground">Local mode is active</p>
        <p className="text-muted-foreground">
          Appwrite is not configured, so this installation runs as a single-user local workspace.
          Data is stored in this browser only.
        </p>
        <Button asChild className="w-full">
          <Link href="/dashboard">Open my workspace</Link>
        </Button>
        <p className="text-xs text-muted-foreground">
          To enable secure login and sync, add{" "}
          <code>NEXT_PUBLIC_APPWRITE_ENDPOINT</code> and{" "}
          <code>NEXT_PUBLIC_APPWRITE_PROJECT_ID</code> to <code>.env.local</code>, then rebuild. See
          the README.
        </p>
      </div>
    );
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    const sdk = getAppwrite();
    if (!sdk) {
      setError("Appwrite client is unavailable");
      setLoading(false);
      return;
    }
    try {
      if (registering) {
        await sdk.account.create(ID.unique(), email.trim(), password, name.trim());
      }
      await sdk.account.createEmailPasswordSession(email.trim(), password);
    } catch (caught) {
      const code = (caught as { code?: number }).code;
      setError(
        code === 401 || code === 403
          ? "Incorrect email or password."
          : ((caught as Error).message ?? "Sign in failed."),
      );
      setLoading(false);
      return;
    }
    await refresh();
    router.replace(redirectTo);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {registering ? (
        <Field label="Name" htmlFor="name" required>
          <Input id="name" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" />
        </Field>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <Field label="Email" htmlFor="email" required>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />
      </Field>

      <Field label="Password" htmlFor="password" required>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete={registering ? "new-password" : "current-password"}
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••••"
            className="pr-10"
          />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </Field>

      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
          Forgot your password?
        </Link>
      </div>

      <Button type="submit" className="w-full" loading={loading}>
        {registering ? <UserPlus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
        {registering ? "Create account" : "Sign in"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {registering ? "Already have an account?" : "New to Invoices Master?"}{" "}
        <button type="button" className="font-medium text-primary hover:underline" onClick={() => { setRegistering((value) => !value); setError(null); }}>
          {registering ? "Sign in" : "Create an account"}
        </button>
      </p>
    </form>
  );
}

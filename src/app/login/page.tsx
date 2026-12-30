import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { Logo, LogoMark } from "@/components/ui/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { APP_TAGLINE } from "@/lib/constants";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-[#0B1220] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(900px 420px at 15% 10%, rgba(113,201,206,0.22), transparent 60%), radial-gradient(600px 400px at 90% 85%, rgba(166,227,233,0.16), transparent 65%)",
          }}
        />
        <div className="relative">
          <Logo size={38} />
        </div>
        <div className="relative max-w-md space-y-5">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">
            {APP_TAGLINE}
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Create invoices, manage clients, track payments and keep your freelance finances
            organized — online or offline, from any device.
          </p>
          <ul className="space-y-2.5 text-sm text-slate-200">
            {[
              "Professional PDF invoices with your branding",
              "Send invoices directly by email",
              "Track partial payments and outstanding balances",
              "Works offline, syncs when you reconnect",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#71C9CE]" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">
          Invoices Master · Private workspace · Your data stays yours
        </p>
      </div>

      {/* Form panel */}
      <div className="relative flex flex-col justify-center px-5 py-12 sm:px-10">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <div className="mx-auto w-full max-w-sm space-y-7">
          <div className="space-y-3 lg:hidden">
            <Logo size={36} />
          </div>
          <div className="space-y-1.5">
            <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-primary">
              Welcome back
            </p>
            <h2 className="text-2xl font-bold tracking-tight">Sign in to your workspace</h2>
            <p className="text-sm text-muted-foreground">
              Use your owner account to access invoices, clients and payments.
            </p>
          </div>

          <Suspense
            fallback={
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <LogoMark size={20} /> Preparing sign in…
              </div>
            }
          >
            <LoginForm />
          </Suspense>

          <div className="space-y-2 border-t border-border pt-4 text-center text-xs text-muted-foreground">
            <p>
              First time here?{" "}
              <Link href="/setup" className="font-semibold text-primary hover:underline">
                Create the owner account
              </Link>
            </p>
            <p>
              <Link href="/dashboard" className="hover:text-foreground">
                Continue to dashboard
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

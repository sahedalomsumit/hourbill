import { Suspense } from "react";
import { LogoMark } from "@/components/ui/logo";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata = { title: "Reset password" };

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center gap-2 text-sm text-muted-foreground">
          <LogoMark size={20} /> Preparing reset…
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}

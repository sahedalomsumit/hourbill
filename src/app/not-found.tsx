import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <Logo size={40} showTagline />
      <div className="space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          The page you are looking for does not exist, or the record was removed on another device.
        </p>
      </div>
      <div className="flex gap-2">
        <Button asChild>
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/invoices">View invoices</Link>
        </Button>
      </div>
    </div>
  );
}

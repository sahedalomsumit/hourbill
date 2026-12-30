import Link from "next/link";
import { WifiOff } from "lucide-react";
import { LogoMark } from "@/components/ui/logo";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <LogoMark size={56} />
      <div className="space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning/15 text-warning">
          <WifiOff className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold">You are offline</h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          This page has not been cached yet. Open Invoices Master once while online — after that,
          your dashboard, clients and invoices stay available without a connection.
        </p>
      </div>
      <Button asChild>
        <Link href="/dashboard">Try the dashboard</Link>
      </Button>
      <p className="text-xs text-muted-foreground">
        Invoices you create offline are saved in this browser and synchronized automatically when
        the connection returns.
      </p>
    </div>
  );
}

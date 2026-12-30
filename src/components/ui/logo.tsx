import { cn } from "@/lib/utils/cn";

/** Invoices Master logo: a document symbol built from the brand palette. */
export function LogoMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      role="img"
      aria-label="Invoices Master logo"
    >
      <rect width="48" height="48" rx="12" fill="#71C9CE" />
      <path
        d="M15 12.5h13.2L34 18.3V33.5a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2v-19a2 2 0 0 1 2-2Z"
        fill="#E3FDFD"
      />
      <path d="M28 12.5 34 18.5h-6v-6Z" fill="#A6E3E9" />
      <path
        d="M19.5 23h9M19.5 27h9M19.5 31h5"
        stroke="#0F172A"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  );
}

export function Logo({
  className,
  showTagline = false,
  size = 32,
}: {
  className?: string;
  showTagline?: boolean;
  size?: number;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <div className="leading-tight">
        <p className="text-[15px] font-bold tracking-tight text-foreground">Invoices Master</p>
        {showTagline ? (
          <p className="text-2xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Invoices Made Simple.
          </p>
        ) : null}
      </div>
    </div>
  );
}

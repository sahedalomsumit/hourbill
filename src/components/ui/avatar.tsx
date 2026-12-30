import { cn } from "@/lib/utils/cn";

const PALETTE = [
  "bg-[#71C9CE]/20 text-[#0f766e] dark:text-[#a6e3e9]",
  "bg-[#A6E3E9]/25 text-[#0f766e] dark:text-[#a6e3e9]",
  "bg-[#CBF1F5]/40 text-[#0f766e] dark:text-[#cbf1f5]",
  "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
];

export function AvatarInitial({
  label,
  size = "md",
  className,
}: {
  label: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const initials = (label || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  const paletteIndex =
    (label || "").split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) % PALETTE.length;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        size === "sm" ? "h-7 w-7 text-2xs" : size === "lg" ? "h-12 w-12 text-sm" : "h-9 w-9 text-xs",
        PALETTE[paletteIndex],
        className,
      )}
      aria-hidden
    >
      {initials || "?"}
    </div>
  );
}

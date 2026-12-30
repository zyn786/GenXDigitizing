import Link from "next/link";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: "bg-[var(--blue)] text-white hover:bg-[var(--blue-dark)]",
  light: "bg-white text-[var(--ink)] hover:bg-[#E8EEF7]",
  outline:
    "border border-[var(--border2)] bg-[var(--surface)] text-[var(--txt)] hover:border-[var(--border3)] hover:bg-[var(--elevated)]",
  glass: "border border-white/35 text-white hover:bg-white/10",
} as const;

/**
 * A link that looks like a button. Server component: no JS shipped, and no
 * <button> nested inside an <a>, which is invalid HTML and gives keyboard users
 * two tab stops for one action.
 */
export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
}: {
  href: string;
  variant?: keyof typeof VARIANTS;
  size?: "md" | "lg";
  className?: string;
  children: React.ReactNode;
}) {
  const cls = cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold no-underline transition-colors duration-150",
    size === "lg" ? "min-h-[52px] px-6 text-[15px]" : "min-h-[44px] px-5 text-sm",
    VARIANTS[variant],
    className
  );
  return /^https?:/.test(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

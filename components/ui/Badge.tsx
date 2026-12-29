// @ts-nocheck
import { cn } from "@/lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  className?: string;
  variant?: "blue" | "orange" | "green" | "red" | "gray" | "purple" | "indigo" | "cyan" | "amber";
}

const variantClasses: Record<string, string> = {
  blue: "bg-[#EFF3FF] text-[#1D4ED8] border-[rgba(37,99,235,0.22)]",
  orange: "bg-[#FFF7ED] text-[#C2410C] border-[rgba(249,115,22,0.22)]",
  green: "bg-[#F0FDF4] text-[#15803D] border-[rgba(22,163,74,0.22)]",
  red: "bg-[#FEF2F2] text-[#B91C1C] border-[rgba(220,38,38,0.22)]",
  gray: "bg-[var(--elevated)] text-[var(--txt2)] border-[var(--border2)]",
  purple: "bg-[#EFF3FF] text-[#1D4ED8] border-[rgba(37,99,235,0.22)]",
  indigo: "bg-[#EFF3FF] text-[#1D4ED8] border-[rgba(37,99,235,0.22)]",
  cyan: "bg-[#EFF3FF] text-[#1D4ED8] border-[rgba(37,99,235,0.22)]",
  amber: "bg-[#FFF7ED] text-[#C2410C] border-[rgba(249,115,22,0.22)]",
};

export function Badge({ children, className, variant = "blue" }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        variantClasses[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

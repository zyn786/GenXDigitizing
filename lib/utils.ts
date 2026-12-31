// @ts-nocheck
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  OrderStatus,
  ServiceType,
  Priority,
  ClientTier,
  PayStatus,
  LeadStage,
  Turnaround,
  ServiceCategory,
} from "@/types";

// ── Tailwind class merging ─────────────────────────────────────
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ── Service definitions ────────────────────────────────────────

export const SERVICE_CATEGORIES: Record<
  ServiceCategory,
  { label: string; emoji: string; color: string; gradient: string }
> = {
  digitizing: {
    label: "Embroidery Digitizing",
    emoji: "🧵",
    color: "#2563EB",
    gradient: "linear-gradient(135deg,#2563EB,#1D4ED8)",
  },
  vector: {
    label: "Vector Redraw",
    emoji: "✏️",
    color: "#F97316",
    gradient: "linear-gradient(135deg,#F97316,#EA580C)",
  },
  sewout: {
    label: "Patch Design",
    emoji: "🏷️",
    color: "#16A34A",
    gradient: "linear-gradient(135deg,#16A34A,#15803D)",
  },
};

export const DEFAULT_PRICES: Record<string, number> = {
  digitizing_standard: 7,
  digitizing_large: 18,
  digitizing_jumbo: 25,
  vector_basic: 8,
  vector_standard: 15,
  vector_complex: 30,
  sewout_standard: 5,
  sewout_large: 10,
  sewout_jumbo: 15,
};

export const TURNAROUND_OPTIONS: Record<
  string,
  { label: string; time: string; icon: string; color: string; note: string }
> = {
  standard: {
    label: "Standard",
    time: "3–24 hours",
    icon: "🕐",
    color: "#2563EB",
    note: "Default for all orders",
  },
  rush: {
    label: "Rush",
    time: "6 hours",
    icon: "⚡",
    color: "#F97316",
    note: "Most designs eligible",
  },
  urgent: {
    label: "Urgent",
    time: "3 hours",
    icon: "🔥",
    color: "#DC2626",
    note: "Standard & vector only",
  },
};

export const OUTPUT_FORMATS = [
  "DST",
  "PES",
  "EMB",
  "JEF",
  "XXX",
  "VIP",
  "HUS",
  "EXP",
  "VP3",
  "SEW",
  "AI",
  "SVG",
  "EPS",
  "PDF",
] as const;

// ── Status / Tier styles ────────────────────────────────────────

export const STATUS_LABEL: Record<string, string> = {
  submitted: "Submitted",
  assigned: "Assigned",
  in_progress: "In Progress",
  review: "QA Review",
  approved: "Approved",
  delivered: "Delivered",
  revision: "Revision",
  refunded: "Refunded",
  cancelled: "Cancelled",
};

export const STATUS_CLASS: Record<string, string> = {
  submitted: "bg-orange-50 text-orange-700 border-orange-200",
  assigned: "bg-sky-50 text-sky-700 border-sky-200",
  in_progress: "bg-blue-50 text-blue-700 border-blue-200",
  review: "bg-amber-50 text-amber-800 border-amber-200",
  approved: "bg-cyan-50 text-cyan-800 border-cyan-200",
  delivered: "bg-green-50 text-green-700 border-green-200",
  revision: "bg-purple-50 text-purple-700 border-purple-200",
  refunded: "bg-gray-100 text-gray-600 border-gray-200",
  cancelled: "bg-red-50 text-red-700 border-red-200",
};

export const TIER_CLASS: Record<string, string> = {
  vip: "bg-[#E76F2E]/15 text-[#E76F2E] border-[#E76F2E]/30",
  active: "bg-green-500/15 text-green-400 border-green-500/30",
  new: "bg-[#2FA4D7]/15 text-[#2FA4D7] border-[#2FA4D7]/30",
};

// ── Formatters ─────────────────────────────────────────────────

export function formatCurrency(amount: number, currency = "USD", compact = false): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: compact || Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: compact ? 1 : 2,
  }).format(amount);
}

/** A missing or broken date shows as a dash. It must never take the page down. */
const hasDate = (date?: string | Date | null): date is string | Date =>
  !!date && !Number.isNaN(new Date(date).getTime());

export function formatDate(
  date: string | Date | null | undefined,
  opts: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
  }
): string {
  return hasDate(date) ? new Intl.DateTimeFormat("en-US", opts).format(new Date(date)) : "—";
}

export function formatDateTime(date: string | Date | null | undefined): string {
  if (!hasDate(date)) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(date));
}

export function formatRelative(date: string | Date): string {
  const ms = Date.now() - new Date(date).getTime();
  const m = Math.floor(ms / 60_000);
  if (m < 1) {
    return "just now";
  }
  if (m < 60) {
    return `${m}m ago`;
  }
  const h = Math.floor(m / 60);
  if (h < 24) {
    return `${h}h ago`;
  }
  const d = Math.floor(h / 24);
  if (d < 7) {
    return `${d}d ago`;
  }
  return formatDate(date);
}

export function formatFileSize(kb: number): string {
  if (kb < 1024) {
    return `${kb} KB`;
  }
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function formatStitchCount(count: number): string {
  return count.toLocaleString("en-US");
}

/**
 * Display name for a client row. Clients who arrive through the upload wizard
 * or a magic link get `company_name: ""` (app/auth/callback/route.ts), so
 * `company_name ?? "—"` rendered blank: "" is not nullish. Falls back to the
 * user's name, then their email.
 */
export function clientName(
  c:
    | {
        company_name?: string | null;
        users?: { full_name?: string | null; email?: string | null } | null;
      }
    | null
    | undefined
): string {
  return c?.company_name?.trim() || c?.users?.full_name?.trim() || c?.users?.email?.trim() || "—";
}

/** Design size in words. Customers often fill in only one side. */
export function sizeText(width?: string | null, height?: string | null): string {
  if (width && height) return `${width}" × ${height}"`;
  if (width) return `${width}" wide`;
  return height ? `${height}" tall` : "";
}

/** Customer notes for display. Older orders saved a width on its own as `2" × "`. */
export function notesText(notes?: string | null): string {
  return (notes ?? "").replace(/(Size: [\d.]+") × "(?!\d)/, "$1 wide").trim();
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

// ── SLA helpers ────────────────────────────────────────────────

export function isOverdue(deadline?: string | null): boolean {
  if (!deadline) {
    return false;
  }
  return new Date(deadline) < new Date();
}

/**
 * Whole hours left: 0 means under an hour left, and anything negative is late.
 * Not rounded to the nearest hour, which called an order that was 20 minutes
 * late "0", the same as one with 20 minutes to go.
 */
export function hoursUntilDeadline(deadline?: string | null): number | null {
  if (!deadline) {
    return null;
  }
  const hours = (new Date(deadline).getTime() - Date.now()) / 3_600_000;
  return hours < 0 ? Math.min(-1, Math.ceil(hours)) : Math.floor(hours);
}

export function slaStatusColor(deadline?: string | null): string {
  const h = hoursUntilDeadline(deadline);
  if (h === null) {
    return "text-slate-400";
  }
  if (h < 0) {
    return "text-red-400";
  }
  if (h < 2) {
    return "text-red-400";
  }
  if (h < 4) {
    return "text-[#E76F2E]";
  }
  return "text-green-400";
}

export function calculateSLADeadline(turnaround: Turnaround, isBigDesign: boolean): Date {
  const now = new Date();
  const hoursMap: Record<Turnaround, number> = {
    standard: isBigDesign ? 12 : 24,
    rush: isBigDesign ? 12 : 6,
    urgent: isBigDesign ? 12 : 3,
  };
  const hours = hoursMap[turnaround];
  return new Date(now.getTime() + hours * 3_600_000);
}

// ── Misc ───────────────────────────────────────────────────────

export function pct(part: number, total: number, decimals = 0): number {
  if (total === 0) {
    return 0;
  }
  return Number(((part / total) * 100).toFixed(decimals));
}

export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) {
    return str;
  }
  return str.slice(0, maxLength - 3) + "…";
}

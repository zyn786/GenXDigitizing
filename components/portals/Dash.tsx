import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { STATUS_CLASS, STATUS_LABEL, cn } from "@/lib/utils";

/**
 * Building blocks shared by the four portal home screens, so a number, a
 * section or a status looks and behaves the same wherever it appears.
 */

export function Panel({
  title,
  link,
  children,
  className,
}: {
  title: string;
  link?: { label: string; href: string };
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]",
        className
      )}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <h2 className="font-syne text-[15px] font-bold leading-snug text-[var(--txt)]">{title}</h2>
        {link && (
          <Link
            href={link.href}
            className="-my-3 inline-flex min-h-[44px] flex-shrink-0 items-center gap-1 text-[13px] font-semibold text-[#2563EB] no-underline hover:underline"
          >
            {link.label} <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export interface Stat {
  label: string;
  value: string;
  sub?: string;
  /** Percent change against the previous period; omitted when unknown. */
  delta?: number | null;
  href?: string;
}

/** One quiet card of figures. Each figure with an href opens the page behind it. */
export function StatRow({ stats, className }: { stats: Stat[]; className?: string }) {
  return (
    <dl
      className={cn(
        "grid gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)]",
        stats.length === 3 ? "grid-cols-3" : "grid-cols-2 lg:grid-cols-4",
        className
      )}
    >
      {stats.map((s) => (
        <div
          key={s.label}
          className={cn(
            "relative bg-[var(--surface)] px-4 py-3.5 sm:px-5",
            s.href && "transition-colors hover:bg-[var(--elevated)]"
          )}
        >
          <dt className="text-[12.5px] font-medium text-[var(--txt2)]">
            {s.href ? (
              <Link
                href={s.href}
                className="text-inherit no-underline after:absolute after:inset-0 after:content-['']"
              >
                {s.label}
              </Link>
            ) : (
              s.label
            )}
          </dt>
          <dd className="num mt-1 text-[22px] font-bold leading-tight text-[var(--txt)] sm:text-2xl">
            {s.value}
          </dd>
          {(s.sub || typeof s.delta === "number") && (
            <dd className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--txt3)]">
              {typeof s.delta === "number" && (
                <span
                  className="inline-flex items-center gap-1 font-semibold"
                  style={{ color: s.delta < 0 ? "var(--red-text)" : "var(--success-text)" }}
                >
                  {s.delta < 0 ? (
                    <TrendingDown size={12} aria-hidden="true" />
                  ) : (
                    <TrendingUp size={12} aria-hidden="true" />
                  )}
                  {s.delta > 0 ? "+" : ""}
                  {s.delta}%
                </span>
              )}
              {s.sub}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex flex-shrink-0 items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[12px] font-semibold",
        STATUS_CLASS[status] ?? STATUS_CLASS.refunded
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

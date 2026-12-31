"use client";

import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** Pieces every portal list page shares: search, filters, tags, empty state. */

export interface FilterTab {
  key: string;
  label: string;
  count?: number;
}

/**
 * One row of filters. Tabs with nothing behind them are hidden, except the
 * first ("All") and the one in use, so the row only offers real choices.
 */
export function FilterTabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: FilterTab[];
  value: string;
  onChange: (key: string) => void;
  label: string;
}) {
  const shown = tabs.filter((t, i) => i === 0 || t.key === value || t.count !== 0);
  return (
    <div
      role="group"
      aria-label={label}
      className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 py-1"
    >
      {shown.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(t.key)}
            className={cn(
              "inline-flex min-h-[40px] flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-[13px] font-semibold transition-colors sm:px-3",
              active
                ? "border-[#2563EB] bg-[#EFF4FF] text-[#1D4ED8]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--txt2)] hover:border-[var(--border3)]"
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="num font-medium opacity-75">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative">
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--txt3)]"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
        placeholder={placeholder}
        className="box-border min-h-[44px] w-full rounded-lg border border-[var(--border2)] bg-[var(--surface)] pl-9 pr-3 text-sm text-[var(--txt)] outline-none focus:border-[#2563EB]"
      />
    </div>
  );
}

const TONE = {
  green: "border-green-200 bg-green-50 text-green-700",
  amber: "border-orange-200 bg-orange-50 text-orange-700",
  blue: "border-blue-200 bg-blue-50 text-blue-700",
  red: "border-red-200 bg-red-50 text-red-700",
  gray: "border-gray-200 bg-gray-100 text-gray-600",
} as const;

export type Tone = keyof typeof TONE;

export function Tag({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex flex-shrink-0 items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[12px] font-semibold",
        TONE[tone]
      )}
    >
      {children}
    </span>
  );
}

export function EmptyNote({
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--border3)] px-6 py-14 text-center">
      <p className="font-syne text-base font-bold text-[var(--txt)]">{title}</p>
      {body && <p className="mt-1 text-sm text-[var(--txt2)]">{body}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

/** Table heading cell and button styles, so every list page matches. */
export const TH =
  "whitespace-nowrap border-b border-[var(--border)] px-4 py-3 text-left text-[12.5px] font-medium text-[var(--txt2)]";
export const BTN =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--txt)] no-underline transition-colors hover:bg-[var(--elevated)] disabled:opacity-60";
export const BTN_PRIMARY =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#2563EB] px-3.5 text-[13px] font-semibold text-white no-underline transition-colors hover:bg-[#1D4ED8] disabled:opacity-60";
/** Rarely needed, so it does not compete with the other buttons. */
export const BTN_QUIET =
  "inline-flex min-h-[40px] items-center rounded-lg px-2.5 text-[13px] font-medium text-[var(--txt2)] hover:bg-[var(--elevated)] hover:text-[#B91C1C] disabled:opacity-60";

/** Asks once more, in place, before something that is hard to undo. */
export function ConfirmButton({
  label,
  ask,
  onConfirm,
  disabled,
  className = BTN_QUIET,
  confirmClassName = "inline-flex min-h-[40px] items-center whitespace-nowrap rounded-lg bg-[#B91C1C] px-3 text-[13px] font-semibold text-white hover:bg-[#991B1B]",
}: {
  label: string;
  ask: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  confirmClassName?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setAsking(true)}
        className={className}
      >
        {label}
      </button>
    );
  }
  return (
    <span role="group" aria-label={label} className="inline-flex gap-2">
      <button
        type="button"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className={confirmClassName}
      >
        {ask}
      </button>
      <button type="button" autoFocus onClick={() => setAsking(false)} className={BTN}>
        No
      </button>
    </span>
  );
}

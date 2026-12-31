"use client";

import { useEffect, useRef, useState } from "react";
import NextImage from "next/image";
import { Check, FileText, Upload, X } from "lucide-react";
import { Chips } from "@/components/portals/FormParts";
import { BIG_DESIGN_HOURS, TURNAROUND_HOURS, turnaroundHours } from "@/lib/sla";
import { cn } from "@/lib/utils";

/** Pieces the step by step order and the one page order for plan customers share. */

export interface Tier {
  id: string;
  category: string;
  label: string;
  size_desc: string | null;
  price: number | string;
  is_big_design: boolean | null;
  credit_cost: number | null;
}

const SERVICE: Record<string, string> = {
  digitizing: "Embroidery digitizing",
  vector: "Vector redraw",
  sewout: "Patch design",
};
export const serviceLabel = (category: string) => SERVICE[category] ?? category;

/** Every size on one list, grouped by service. `cost` is a price or a number of credits. */
export function SizePicker({
  tiers,
  value,
  onPick,
  cost,
}: {
  tiers: Tier[];
  value: string | null;
  onPick: (tier: Tier) => void;
  cost: (tier: Tier) => string;
}) {
  const categories = [...new Set(tiers.map((t) => t.category))];
  return (
    <div className="space-y-4">
      {categories.map((category) => (
        <fieldset key={category} className="min-w-0">
          <legend className="mb-1.5 text-[13px] font-medium text-[var(--txt)]">
            {serviceLabel(category)}
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {tiers
              .filter((t) => t.category === category)
              .map((t) => {
                const on = t.id === value;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onPick(t)}
                    className={cn(
                      "flex min-h-[56px] items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors sm:items-start",
                      on
                        ? "border-[#2563EB] bg-[#EFF4FF]"
                        : "border-[var(--border2)] bg-[var(--surface)] hover:border-[var(--border3)]"
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug text-[var(--txt)]">
                        {t.label}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-[var(--txt2)]">
                        {t.size_desc}
                      </span>
                      <span className="num mt-1.5 hidden text-base font-bold text-[var(--txt)] sm:block">
                        {cost(t)}
                      </span>
                    </span>
                    <span className="num flex-shrink-0 text-base font-bold text-[var(--txt)] sm:hidden">
                      {cost(t)}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border",
                        on ? "border-[#2563EB] bg-[#2563EB] text-white" : "border-[var(--border3)]"
                      )}
                    >
                      {on && <Check size={12} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

const SPEEDS = [
  { value: "standard", label: `${TURNAROUND_HOURS.standard} hours` },
  { value: "rush", label: `${TURNAROUND_HOURS.rush} hours` },
  { value: "urgent", label: `${TURNAROUND_HOURS.urgent} hours` },
];

/** All speeds cost the same. A large design has one speed, so there is nothing to pick. */
export function SpeedPicker({
  value,
  onChange,
  isBig,
}: {
  value: string;
  onChange: (speed: string) => void;
  isBig: boolean;
}) {
  if (isBig) {
    return (
      <p className="text-sm text-[var(--txt2)]">
        Large designs are ready in about {BIG_DESIGN_HOURS} hours.
      </p>
    );
  }
  return (
    <div>
      <Chips
        label="How soon do you need it?"
        options={SPEEDS}
        isOn={(v) => v === value}
        onPick={onChange}
      />
      <p className="mt-1.5 text-[12.5px] text-[var(--txt2)]">Faster costs nothing extra.</p>
    </div>
  );
}

export const readyIn = (turn: string, isBig: boolean) => `${turnaroundHours(turn, isBig)} hours`;

export const FORMATS = [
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
];

const ACCEPT = ".png,.jpg,.jpeg,.webp,.pdf,.ai,.eps,.svg,.dst";
const MAX_MB = 50;
const MAX_FILES = 10;

const sizeOf = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const sameFile = (a: File, b: File) =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <span className="relative flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] text-[var(--txt2)]">
      {url ? (
        <NextImage src={url} alt="" fill unoptimized className="object-cover" />
      ) : (
        <FileText size={17} aria-hidden="true" />
      )}
    </span>
  );
}

/** Tap to choose artwork, or drop it here on a computer. */
export function ArtworkPicker({
  files,
  onChange,
}: {
  files: File[];
  onChange: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  function add(list: FileList) {
    const next = [...files];
    const bad: string[] = [];
    for (const f of Array.from(list)) {
      if (f.size > MAX_MB * 1024 * 1024) bad.push(`${f.name} is larger than ${MAX_MB} MB`);
      else if (next.some((g) => sameFile(f, g))) bad.push(`${f.name} is already added`);
      else if (next.length >= MAX_FILES) bad.push(`${f.name} was left out, ${MAX_FILES} files max`);
      else next.push(f);
    }
    setProblems(bad);
    onChange(next);
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        aria-label="Artwork files"
        onChange={(e) => {
          if (e.target.files?.length) add(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files.length) add(e.dataTransfer.files);
        }}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 text-center transition-colors",
          files.length ? "min-h-[56px] py-2.5" : "min-h-[112px] py-5",
          over
            ? "border-[#2563EB] bg-[#EFF4FF]"
            : "border-[var(--border3)] bg-[var(--surface)] hover:border-[#2563EB]"
        )}
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB]">
          <Upload size={17} aria-hidden="true" />
          {files.length ? "Add more files" : "Add your artwork"}
        </span>
        {!files.length && (
          <span className="text-[12.5px] text-[var(--txt2)]">
            Photo, PDF, AI, EPS, SVG or DST, up to {MAX_MB} MB each
          </span>
        )}
      </button>
      {problems.map((p) => (
        <p key={p} role="alert" className="mt-1.5 text-[13px] text-[#B91C1C]">
          {p}
        </p>
      ))}
      {files.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${f.size}-${f.lastModified}`}
              className="flex items-center gap-3 py-2"
            >
              <Thumb file={f} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-[var(--txt)]">{f.name}</span>
                <span className="text-[12.5px] text-[var(--txt2)]">{sizeOf(f.size)}</span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                onClick={() => {
                  setProblems([]);
                  onChange(files.filter((_, j) => j !== i));
                }}
                className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-[var(--txt2)] hover:bg-[var(--elevated)] hover:text-[#B91C1C]"
              >
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function UploadBar({ progress, onCancel }: { progress: number; onCancel: () => void }) {
  return (
    <div role="status" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="mb-2 flex items-center justify-between gap-3 text-sm font-semibold text-[var(--txt)]">
        <span className="num">Uploading artwork, {progress}%</span>
        <button
          type="button"
          onClick={onCancel}
          className="-my-2 min-h-[40px] px-2 text-[13px] font-semibold text-[#B91C1C]"
        >
          Cancel
        </button>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]">
        <div
          className="h-full rounded-full bg-[#2563EB] transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

/** What is still missing, said next to the button that was pressed. */
export function Missing({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-center text-[13px] font-medium text-[#B91C1C]">
      {children}
    </p>
  );
}

export const CARD =
  "space-y-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5";
export const BIG_BUTTON =
  "inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60";

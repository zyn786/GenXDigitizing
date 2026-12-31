"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useDropzone } from "react-dropzone";
import { toast } from "sonner";
import { ArrowLeft, ChevronDown, Upload } from "lucide-react";
import { BTN, ConfirmButton } from "@/components/portals/ListTools";
import { cn } from "@/lib/utils";

/** Pieces the admin forms share. */

export const INPUT =
  "box-border min-h-[44px] w-full rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-3 text-sm text-[var(--txt)] outline-none focus:border-[#2563EB] disabled:bg-[var(--elevated)] disabled:text-[var(--txt2)]";
/** Grows with its text where the browser can; elsewhere it keeps its rows. */
export const TEXTAREA = cn(
  INPUT,
  "block resize-y py-2.5 leading-relaxed [field-sizing:content] [min-height:5rem]"
);

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-[var(--txt)]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12.5px] text-[var(--txt2)]">{hint}</span>}
    </label>
  );
}

/** Back on the left, actions on the right, always in reach while scrolling. */
export function FormBar({
  dirty,
  onClose,
  children,
}: {
  dirty: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="sticky -top-3 z-20 -mx-3 -mt-3 mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:mb-4 sm:px-6 xl:-top-7 xl:-mt-7">
      {dirty ? (
        <ConfirmButton
          label="Back"
          ask="Leave without saving"
          onConfirm={onClose}
          className={BTN}
        />
      ) : (
        <button type="button" onClick={onClose} className={BTN}>
          <ArrowLeft size={15} aria-hidden="true" /> Back
        </button>
      )}
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

/** A closed panel for things that are rarely changed. */
export function Fold({
  title,
  summary,
  children,
}: {
  title: string;
  summary?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--elevated)] sm:px-5"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-syne text-[15px] font-bold leading-snug text-[var(--txt)]">
              {title}
            </span>
            {summary && !open && (
              <span
                className="block truncate text-[13px] font-normal text-[var(--txt2)]"
                style={{ fontFamily: 'var(--font-inter), "Inter", sans-serif' }}
              >
                {summary}
              </span>
            )}
          </span>
          <ChevronDown
            size={17}
            aria-hidden="true"
            className={cn(
              "flex-shrink-0 text-[var(--txt2)] transition-transform",
              open && "rotate-180"
            )}
          />
        </button>
      </h2>
      {open && <div className="space-y-4 px-4 pb-4 pt-1 sm:px-5 sm:pb-5">{children}</div>}
    </section>
  );
}

/** A few choices, all in view. */
export function Chips({
  label,
  options,
  isOn,
  onPick,
}: {
  label: string;
  options: { value: string; label: string }[];
  isOn: (value: string) => boolean;
  onPick: (value: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[13px] font-medium text-[var(--txt)]">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={isOn(o.value)}
            onClick={() => onPick(o.value)}
            className={cn(
              "min-h-[40px] rounded-lg border px-3 text-[13px] font-semibold transition-colors",
              isOn(o.value)
                ? "border-[#2563EB] bg-[#EFF4FF] text-[#1D4ED8]"
                : "border-[var(--border2)] text-[var(--txt2)] hover:border-[var(--border3)]"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function ShowSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 text-sm font-medium text-[var(--txt)]">
      Show on the website
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-6 w-11 flex-shrink-0 rounded-full bg-[#9CA3AF] transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform after:content-[''] peer-checked:bg-[#2563EB] peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#2563EB]"
      />
    </label>
  );
}

export interface UploadedPhoto {
  url: string;
  thumbnailUrl?: string;
  blurhash?: string;
  width?: number;
  height?: number;
}

/** One request per photo, so one that is refused does not lose the others. */
export async function uploadPhotos(files: File[]): Promise<UploadedPhoto[]> {
  const done: UploadedPhoto[] = [];
  for (const file of files) {
    const body = new FormData();
    body.append("files", file);
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body });
      if (!res.ok) {
        throw new Error(res.status === 413 ? "the photo is too large" : "please try again");
      }
      done.push(...(await res.json()));
    } catch (e) {
      const why = e instanceof TypeError ? "check your connection" : (e as Error).message;
      toast.error(`${file.name} was not uploaded: ${why}`);
    }
  }
  return done;
}

/** Tap to choose photos, or drop them here on a computer. */
export function PhotoDrop({
  label,
  multiple = false,
  maxMb = 16,
  onUploaded,
  onBusy,
  className,
}: {
  label: string;
  multiple?: boolean;
  maxMb?: number;
  onUploaded: (photos: UploadedPhoto[]) => void;
  onBusy?: (busy: boolean) => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".avif"] },
    maxSize: maxMb * 1024 * 1024,
    multiple,
    disabled: busy,
    onDropRejected: (bad) =>
      toast.error(
        bad[0]?.errors[0]?.code === "file-too-large"
          ? `Photos can be up to ${maxMb} MB each`
          : bad[0]?.errors[0]?.code === "too-many-files"
            ? "Choose one photo here"
            : "Use a PNG, JPG or WebP photo"
      ),
    onDropAccepted: async (files) => {
      setBusy(true);
      onBusy?.(true);
      const photos = await uploadPhotos(files);
      setBusy(false);
      onBusy?.(false);
      if (photos.length) onUploaded(photos);
    },
  });
  return (
    <div
      {...getRootProps({
        role: "button",
        "aria-label": label,
        className: cn(
          "flex min-h-[72px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-3 text-center text-[13px] font-semibold transition-colors",
          isDragActive
            ? "border-[#2563EB] bg-[#EFF4FF] text-[#1D4ED8]"
            : "border-[var(--border3)] text-[var(--txt2)] hover:border-[#2563EB] hover:text-[var(--txt)]",
          className
        ),
      })}
    >
      <input {...getInputProps()} />
      <Upload size={16} aria-hidden="true" className="flex-shrink-0" />
      {busy ? "Uploading…" : label}
    </div>
  );
}

/** Asks before the tab is closed or reloaded with unsaved work. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);
}

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");

/** "a, b ,, c" → ["a","b","c"]. Used on save, never while typing. */
export function parseKeywords(text: string): string[] {
  return [
    ...new Set(
      text
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    ),
  ];
}

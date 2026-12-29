"use client";

import { Glyph } from "@/components/ui/Glyph";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { Upload, X, FileText } from "lucide-react";
import { Input, Textarea, Select } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

const SERVICES = [
  "Embroidery Digitizing",
  "Vector Redraw",
  "Patch Design",
  "Format Conversion",
  "Other",
];

const ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "image/vnd.adobe.photoshop",
  "application/postscript",
  "application/illustrator",
];

export function ContactForm() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    company: "",
    service: "",
    message: "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const upd =
    (k: string) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!ALLOWED_TYPES.includes(f.type)) {
      toast.error("Please upload PNG, JPG, WEBP, PDF, AI, or PSD files.");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      toast.error("File must be under 20MB.");
      return;
    }
    setFile(f);
  }

  function removeFile() {
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();

    // All fields required
    if (!form.name || !form.email || !form.company || !form.service || !form.message) {
      toast.error("Please fill in all fields before sending.");
      return;
    }

    setSending(true);

    try {
      const fd = new FormData();
      fd.append("name", form.name);
      fd.append("email", form.email);
      fd.append("company", form.company);
      fd.append("service", form.service);
      fd.append("message", form.message);
      // The honeypot has to travel with the request or the server's check can
      // never fire. This field is rendered in the form but was never appended —
      // the route's `if (formData.get("website"))` was dead code, so the form
      // had no bot protection beyond the rate limiter.
      fd.append("website", honeypotRef.current?.value ?? "");
      if (file) fd.append("artwork", file);

      const res = await fetch("/api/contact", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Failed to send message");
        return;
      }

      setReference(typeof data.reference === "string" ? data.reference : null);
      setDone(true);
      toast.success(
        file
          ? "Request sent with artwork — we reply within 1 hour"
          : "Request sent — we reply within 1 hour"
      );
    } catch {
      toast.error("Network error — try again or email support");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl border border-[#16A34A]/20 bg-[var(--surface)] p-6 text-center shadow-[0_20px_60px_rgba(22,163,74,0.12)] sm:p-10">
        <div className="mb-3 text-4xl sm:mb-4 sm:text-[54px]"><Glyph e="✅" /></div>

        <h3 className="mb-2 font-syne text-lg font-bold text-[#16A34A] sm:text-[22px]">
          Request Sent
        </h3>

        <p className="mb-4 text-xs text-[var(--txt2)] sm:text-sm">
          We'll reply to <span className="font-semibold text-[var(--txt)]">{form.email}</span>{" "}
          within 1 hour.
        </p>

        {reference ? (
          <div className="mb-4 sm:mb-6">
            <p className="text-[12px] font-semibold text-[#16A34A] sm:text-[13px]">
              Your reference:{" "}
              <span className="font-mono text-[15px] font-bold sm:text-[17px]">{reference}</span>
            </p>
            <p className="mt-1 text-[11px] text-[var(--txt3)] sm:text-[12px]">
              Quote this in any follow-up and we can find your request immediately.
            </p>
          </div>
        ) : (
          <div className="mb-4 sm:mb-6" />
        )}

        <Button
          variant="grad"
          onClick={() => {
            setDone(false);
            setFile(null);
            setReference(null);
          }}
        >
          Send Another Request →
        </Button>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-[var(--border2)] bg-[var(--surface)] p-4 sm:p-7 md:p-8">
      <div className="pointer-events-none absolute -right-20 -top-20 h-[220px] w-[220px] rounded-full bg-[#2563EB]/20 blur-3xl" />

      <div className="mb-4 sm:mb-5">
        <h3 className="font-syne text-lg font-bold sm:text-xl">Send Your Request</h3>

        <p className="mt-1 text-xs text-[var(--txt3)] sm:text-sm">
          Tell us what you need — artwork optional, we reply within 1 hour
        </p>

        <div className="mt-2 flex flex-wrap gap-1.5 sm:mt-3 sm:gap-2">
          <span className="rounded-full border border-[#16A34A]/20 bg-[#16A34A]/10 px-2 py-1 text-[10px] text-[#16A34A] sm:text-[11px]">
            <Glyph e="⚡" /> Fast Reply
          </span>
          <span className="rounded-full border border-[#2563EB]/20 bg-[#2563EB]/10 px-2 py-1 text-[10px] text-[#2563EB] sm:text-[11px]">
            <Glyph e="🧵" /> Expert Team
          </span>
          <span className="rounded-full border border-[#F97316]/20 bg-[#F97316]/10 px-2 py-1 text-[10px] text-[#F97316] sm:text-[11px]">
            <Glyph e="🔒" /> Secure
          </span>
        </div>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3 sm:gap-4">
        {/* Honeypot — hidden from humans, filled by bots */}
        <div
          className="pointer-events-none absolute opacity-0"
          style={{ top: -9999, left: -9999 }}
          aria-hidden="true"
        >
          <input ref={honeypotRef} type="text" name="website" tabIndex={-1} autoComplete="off" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Your Name *"
            value={form.name}
            onChange={upd("name")}
            placeholder="John Doe"
          />

          <Input
            label="Email *"
            type="email"
            value={form.email}
            onChange={upd("email")}
            placeholder="john@example.com"
          />
        </div>

        <Input
          label="Company *"
          value={form.company}
          onChange={upd("company")}
          placeholder="Your business name"
        />

        <Select label="Service Needed *" value={form.service} onChange={upd("service")}>
          <option value="">Select service…</option>
          {SERVICES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>

        <Textarea
          label="Project Details *"
          value={form.message}
          onChange={upd("message")}
          rows={4}
          placeholder="Tell us size, colors, placement, deadline, and requirements…"
        />

        {/* File Upload */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--txt2)]">
            Upload Artwork *
          </label>

          {file ? (
            <div className="flex items-center gap-3 rounded-xl border border-[var(--border2)] bg-[var(--bg)] p-3">
              <FileText size={18} className="flex-shrink-0 text-[#2563EB]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[var(--txt)]">{file.name}</p>
                <p className="text-[10px] text-[var(--txt3)]">
                  {(file.size / 1024 / 1024).toFixed(1)} MB
                </p>
              </div>
              <button
                type="button"
                onClick={removeFile}
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border border-[var(--border2)] bg-[var(--elevated)] text-[var(--txt3)] transition-colors hover:text-[var(--txt)]"
              >
                <X size={12} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-[var(--border2)] bg-[var(--bg)] p-4 text-[var(--txt3)] transition-all hover:border-[#2563EB] hover:bg-[#2563EB]/5 hover:text-[#2563EB]"
            >
              <Upload size={20} />
              <span className="text-xs font-medium">Click to upload artwork (optional)</span>
              <span className="text-[10px]">PNG, JPG, WEBP, PDF, AI, PSD — max 20MB</span>
            </button>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf,.ai,.psd"
            onChange={handleFile}
            className="hidden"
          />
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="grad"
            size="md"
            className="w-full"
            loading={sending}
          >
            <span className="sm:hidden">Send Request — Reply in 1 Hour</span>
            <span className="hidden sm:inline">Send Request — Reply in 1 Hour</span>
          </Button>

          <p className="mt-2 text-center text-[10px] text-[var(--txt3)] sm:mt-3 sm:text-[11px]">
            Artwork optional • Securely uploaded
          </p>
        </div>
      </form>
    </div>
  );
}

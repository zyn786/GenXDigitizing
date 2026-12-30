// @ts-nocheck
"use client";
import { Glyph } from "@/components/ui/Glyph";
import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Crown, Upload, Check, X, Image as ImageIcon, AlertTriangle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getCreditCost } from "@/lib/plans";

const txt = "var(--txt)",
  txt2 = "var(--txt2)",
  txt3 = "var(--txt3)";
const GREEN = { icon: "#059669", text: "#047857", bgSoft: "rgba(16,185,129,0.08)" };
const PURPLE = { icon: "#2563EB", text: "#1D4ED8", bgSoft: "rgba(59,130,246,0.08)" };
const TURNS = [
  { id: "standard", label: "Standard", time: "24h", icon: "🕐" },
  { id: "rush", label: "Rush", time: "6h", icon: "⚡" },
  { id: "urgent", label: "Urgent", time: "3h", icon: "🔥" },
];

const MAX_SIZE = 25 * 1024 * 1024; // 25MB
const MAX_FILES = 10;
const ACCEPT = "image/*,.pdf,.ai,.eps,.svg,.dst";

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function fileFingerprint(f: File): string {
  return `${f.name}::${f.size}::${f.lastModified}`;
}

// Deadline rule lives in lib/sla so this file, NewOrderWizard and the CRM path agree.

interface Props {
  tiers: any[];
  clientId: string;
  userId: string;
  subscription: any;
  creditBalance: number;
  reorder?: { category: string | null; designName: string };
  reorderNote?: string;
}

export function QuickOrder({
  tiers,
  clientId,
  userId,
  subscription,
  creditBalance,
  reorder,
  reorderNote,
}: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [sel, setSel] = useState<any>(null);
  const [turn, setTurn] = useState("standard");
  const [fmt, setFmt] = useState("DST");
  const [designName, setDesignName] = useState(reorder?.designName ?? "");
  const [notes, setNotes] = useState(reorderNote ?? "");
  const [w, setW] = useState("");
  const [h, setH] = useState("");
  const [files, setFiles] = useState<any[]>([]);
  const fileRef = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [instructions, setInstructions] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  // Stable per submission so a double-click or a retry reuses one order.
  const idemKeyRef = useRef<string | null>(null);

  const grouped: any = {};
  for (const t of tiers) {
    grouped[t.category] = grouped[t.category] || [];
    grouped[t.category].push(t);
  }
  const cats = Object.keys(grouped);
  const [subCat, setSubCat] = useState(
    reorder?.category && grouped[reorder.category] ? reorder.category : cats[0] || "digitizing"
  );
  const isBig = sel?.is_big_design;
  const selTurn = (TURNS || []).find((t) => t.id === turn) || TURNS[0];
  const qty = parseInt(quantity) || 1;
  const creditCost = sel ? getCreditCost(subscription.plan, !!isBig, sel.credit_cost) : 0;
  const subRemaining =
    subscription.designs_total -
    subscription.designs_used +
    (subscription.designs_rolled_over || 0);
  const needed = creditCost * qty;
  const displayCredits = needed;
  const displayExtra = subRemaining < needed ? Math.min(creditBalance, needed - subRemaining) : 0;

  function addFiles(incoming: FileList | File[]) {
    const arr = Array.from(incoming);
    const errs: string[] = [];
    const prints = new Set(files.map((f: any) => fileFingerprint(f.file || f)));
    const added: File[] = [];
    for (const f of arr) {
      if (f.size > MAX_SIZE) {
        errs.push(`${f.name} exceeds ${formatSize(MAX_SIZE)}`);
        continue;
      }
      const fp = fileFingerprint(f);
      if (prints.has(fp)) {
        errs.push(`${f.name} already added`);
        continue;
      }
      prints.add(fp);
      added.push(f);
    }
    if (added.length) {
      setFiles((p: any) => {
        const combined = [...p, ...added];
        return combined.slice(0, MAX_FILES);
      });
      // Auto-fill design name from first file
      if (!designName.trim()) {
        const name = added[0].name
          .replace(/\.[^.]+$/, "")
          .replace(/[_\-]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        setDesignName(name.slice(0, 50));
      }
      if (files.length + added.length > MAX_FILES) {
        errs.push(`Max ${MAX_FILES} files; extra skipped`);
      }
    }
    if (errs.length) setErrors(errs);
    else setErrors([]);
  }

  function removeFile(i: number) {
    setFiles((p: any) => p.filter((_: any, j: number) => j !== i));
    setErrors([]);
  }

  function clearAll() {
    setFiles([]);
    setErrors([]);
  }

  async function placeOrder() {
    if (!sel) {
      toast.error("Select a tier");
      return;
    }
    if (!designName.trim()) {
      toast.error("Enter a design name");
      return;
    }
    if (files.length === 0) {
      toast.error("Upload artwork");
      return;
    }
    let usePlanCredits = 0,
      useExtraCredits = 0;
    if (subRemaining >= needed) {
      usePlanCredits = needed;
    } else {
      usePlanCredits = Math.max(0, subRemaining);
      const s = needed - usePlanCredits;
      if (creditBalance >= s) {
        useExtraCredits = s;
      } else {
        toast.error(`Need ${needed} credits. Plan: ${subRemaining}, Extra: ${creditBalance}.`);
        return;
      }
    }
    setBusy(true);
    setUploadProgress(0);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      // Order + credit consumption both happen server-side. The credits used to
      // be decremented here with `.catch(()=>{})`, so a failed decrement silently
      // produced a free order.
      const createRes = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_tier_id: sel.id,
          turnaround: turn,
          output_format: fmt,
          width_inches: w || null,
          height_inches: h || null,
          placement_notes: notes,
          design_name: designName,
          quantity: qty,
          use_credits: true,
          file_count: files.length,
          idempotency_key: (idemKeyRef.current ??= crypto.randomUUID()),
        }),
      });

      const created = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !created?.order) {
        toast.error(created?.error || "Could not place the order. Please try again.");
        setBusy(false);
        return;
      }
      const order = created.order;
      idemKeyRef.current = null; // consumed

      if (controller.signal.aborted) return;

      // Upload with progress via XHR
      const uploadResult = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/upload/artwork");
        // Same missing deadline as NewOrderWizard: without it a stalled
        // connection never settles the promise and the progress bar just stops.
        xhr.timeout = 180000;
        const onAbort = () => {
          xhr.abort();
          resolve({ ok: false, error: "Upload cancelled" });
        };
        controller.signal.addEventListener("abort", onAbort, { once: true });
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
        });
        xhr.addEventListener("load", () => {
          controller.signal.removeEventListener("abort", onAbort);
          if (xhr.status >= 200 && xhr.status < 300) resolve({ ok: true });
          else {
            let msg = "Upload failed";
            try {
              const e = JSON.parse(xhr.responseText);
              msg = e.error || msg;
            } catch {}
            resolve({ ok: false, error: msg });
          }
        });
        xhr.addEventListener("error", () => {
          controller.signal.removeEventListener("abort", onAbort);
          resolve({ ok: false, error: "Network error — check your connection" });
        });
        xhr.addEventListener("timeout", () => {
          controller.signal.removeEventListener("abort", onAbort);
          resolve({
            ok: false,
            error: "Upload timed out — the order is placed, but your artwork did not arrive",
          });
        });
        xhr.addEventListener("abort", () => {
          controller.signal.removeEventListener("abort", onAbort);
          resolve({ ok: false, error: "Upload cancelled" });
        });
        const fd = new FormData();
        fd.append("orderId", order.id);
        for (const f of files) fd.append("files", f);
        xhr.send(fd);
      });

      if (!uploadResult.ok) {
        // See NewOrderWizard: the order stays in `submitted` so the team is told
        // and the SLA monitor keeps watching it, rather than being cancelled into
        // silence.
        await fetch(`/api/orders/${order.id}/artwork-failed`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: uploadResult.error || "upload failed" }),
        }).catch(() => {});
        toast.error(
          `${uploadResult.error || "Upload failed"} — your order was placed and our team will contact you about the artwork.`
        );
        router.push(`/client/my-orders/${order.id}`);
        return;
      }

      if (created?.credits?.warning) {
        toast.warning(
          "Your order was placed, but credit usage needs a quick manual check by our team."
        );
      }
      toast.success("Order placed!");
      router.push(`/client/my-orders/${order.id}`);
    } catch (err: any) {
      toast.error(err?.message || "Error");
    } finally {
      setBusy(false);
      setUploadProgress(0);
      abortRef.current = null;
    }
  }

  const inputCls = "w-full rounded-lg px-2.5 py-2 text-[12px] border outline-none";
  const inputStyle = { background: "var(--elevated)", borderColor: "var(--border2)", color: txt };

  const isUploading = busy && uploadProgress > 0;
  const canSubmit = sel && designName.trim() && files.length > 0 && !busy;

  return (
    <div className="portal-content pb-24" style={{ background: "var(--bg)" }}>
      <div className="mx-auto max-w-[600px]">
        {/* Header — stitch-inspired */}
        <div
          className="relative mb-2 overflow-hidden rounded-xl p-3"
          style={{
            background:
              "linear-gradient(135deg, rgba(220,38,38,0.04), rgba(245,158,11,0.04), rgba(37,99,235,0.03))",
            border: "2px dashed rgba(245,158,11,0.2)",
          }}
        >
          <div className="mb-1 flex items-center gap-1.5">
            <Crown size={16} style={{ color: "#F59E0B" }} />
            <h2 className="font-syne text-base font-bold" style={{ color: txt }}>
              Quick Order
            </h2>
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{ background: "rgba(37,99,235,0.1)", color: "#2563EB" }}
            >
              {subscription.plan.toUpperCase()}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px]" style={{ color: txt3 }}>
            <span style={{ fontWeight: 700, color: GREEN.text, fontSize: 20 }}>{subRemaining}</span>{" "}
            credits left
            {creditBalance > 0 && (
              <span style={{ color: "#F59E0B", fontWeight: 700 }}>+{creditBalance} extra</span>
            )}
            <span className="ml-auto">
              1 credit = standard · {getCreditCost(subscription.plan, true)} = complex
            </span>
          </div>
        </div>

        {/* 1. Choose service */}
        <div className="mb-2">
          <p
            className="mb-1.5 text-[10px] font-bold uppercase tracking-wider"
            style={{ color: txt3 }}
          >
            1. Choose service
          </p>
          <div className="mb-1.5 flex gap-1 overflow-x-auto">
            {cats.map((c) => (
              <button
                key={c}
                onClick={() => setSubCat(c)}
                className="whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold capitalize"
                style={{
                  background: subCat === c ? PURPLE.bgSoft : "transparent",
                  borderColor: subCat === c ? PURPLE.icon + "44" : "var(--border2)",
                  color: subCat === c ? PURPLE.text : txt3,
                }}
              >
                <Glyph e={c === "digitizing" ? "🧵" : c === "vector" ? "✏️" : "🪡"} /> {c}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(grouped[subCat] || []).map((t: any) => {
              const tc = getCreditCost(subscription.plan, !!t.is_big_design, t.credit_cost);
              const s = sel?.id === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setSel(t)}
                  className="cursor-pointer rounded-lg p-2 text-center transition-all active:scale-[0.97]"
                  style={{
                    background: s ? PURPLE.bgSoft : "var(--elevated)",
                    border: "1.5px solid " + (s ? PURPLE.icon : "var(--border2)"),
                  }}
                >
                  <div
                    className="mb-0.5 text-[11px] font-bold"
                    style={{ color: s ? PURPLE.text : txt }}
                  >
                    {t.label}
                  </div>
                  <div className="mb-0.5 text-[10px]" style={{ color: txt3 }}>
                    {t.size_desc}
                  </div>
                  <div
                    className="text-[11px] font-bold"
                    style={{ color: tc > 1 ? "#F97316" : GREEN.text }}
                  >
                    {tc} credit{tc !== 1 ? "s" : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Name & Upload */}
        <div className="mb-2">
          <p
            className="mb-1.5 text-[10px] font-bold uppercase tracking-wider"
            style={{ color: txt3 }}
          >
            2. Design name & artwork
          </p>
          <input
            value={designName}
            onChange={(e) => setDesignName(e.target.value)}
            placeholder="Design name (auto-filled from file)"
            aria-label="Design name"
            className={inputCls + " mb-1.5"}
            style={inputStyle}
          />

          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              const nf = Array.from(e.target.files || []);
              if (nf.length) {
                addFiles(nf);
                e.target.value = "";
              }
            }}
          />

          {/* Drop zone with DnD */}
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
            }}
            className="cursor-pointer rounded-xl border-2 border-dashed py-3 text-center transition-all"
            style={{
              borderColor: dragOver ? "#2563EB" : files.length ? GREEN.icon : "var(--border2)",
              background: dragOver
                ? "rgba(37,99,235,0.04)"
                : files.length
                  ? GREEN.bgSoft
                  : "transparent",
            }}
          >
            {files.length > 0 ? (
              <p className="text-[12px] font-semibold" style={{ color: GREEN.text }}>
                ✓ {files.length} file(s) — click or drop more
              </p>
            ) : (
              <>
                <p
                  className="mb-0.5 text-[12px] font-semibold"
                  style={{ color: dragOver ? "#2563EB" : txt2 }}
                >
                  {dragOver ? "Drop files here" : "Upload artwork"}
                </p>
                <p className="text-[10px]" style={{ color: txt3 }}>
                  Drag & drop or click · {formatSize(MAX_SIZE)} max
                </p>
              </>
            )}
          </div>

          {/* Errors */}
          {errors.length > 0 && (
            <div
              className="mt-1.5 rounded-lg border p-2"
              style={{ background: "rgba(239,68,68,0.06)", borderColor: "rgba(239,68,68,0.2)" }}
            >
              {errors.map((e, i) => (
                <p
                  key={i}
                  className="flex items-center gap-1 text-[10px]"
                  style={{ color: "#B91C1C" }}
                >
                  <AlertTriangle size={10} /> {e}
                </p>
              ))}
            </div>
          )}

          {/* File list with thumbnails */}
          {files.length > 0 && (
            <div className="mt-1.5 max-h-[120px] space-y-1 overflow-y-auto">
              {files.map((f: any, i: number) => {
                const isImage =
                  f.type?.startsWith("image/") || /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(f.name);
                return (
                  <div
                    key={i}
                    className="flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px]"
                    style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                  >
                    <div
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-md border"
                      style={{ background: "var(--bg)", borderColor: "var(--border2)" }}
                    >
                      {isImage ? (
                        <ImageIcon size={12} style={{ color: txt3 }} />
                      ) : (
                        <ImageIcon size={12} style={{ color: txt3 }} />
                      )}
                    </div>
                    <span className="flex-1 truncate" style={{ color: txt }}>
                      {f.name}
                    </span>
                    <span className="flex-shrink-0 text-[10px]" style={{ color: txt3 }}>
                      {formatSize(f.size || 0)}
                    </span>
                    <button
                      onClick={() => removeFile(i)}
                      className="cursor-pointer border-none bg-transparent font-bold text-[#BE185D]"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
              {files.length > 1 && (
                <button
                  onClick={clearAll}
                  className="w-full cursor-pointer border-none bg-transparent py-1 text-[10px] font-medium"
                  style={{ color: "#B91C1C" }}
                >
                  Clear all
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3. Details */}
        <div className="mb-2">
          <p
            className="mb-1.5 text-[10px] font-bold uppercase tracking-wider"
            style={{ color: txt3 }}
          >
            3. Details (optional)
          </p>
          <div className="mb-1.5 grid grid-cols-3 gap-1.5">
            <input
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Qty: 1"
              type="number"
              min="1"
              className={inputCls}
              style={inputStyle}
            />
            <input
              value={w}
              onChange={(e) => setW(e.target.value)}
              placeholder="Width (in)"
              type="number"
              step="0.1"
              className={inputCls}
              style={inputStyle}
            />
            <input
              value={h}
              onChange={(e) => setH(e.target.value)}
              placeholder="Height (in)"
              type="number"
              step="0.1"
              className={inputCls}
              style={inputStyle}
            />
          </div>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Placement / Notes"
            className={inputCls + " mb-1.5"}
            style={inputStyle}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="flex-shrink-0 text-[9px] font-bold uppercase tracking-wider"
              style={{ color: txt3 }}
            >
              Format
            </span>
            <div className="scrollbar-none flex flex-nowrap gap-1 overflow-x-auto">
              {["DST", "PES", "EMB", "JEF", "EXP", "VP3"].map((f) => (
                <button
                  key={f}
                  onClick={() => setFmt(f)}
                  className="flex-shrink-0 cursor-pointer whitespace-nowrap rounded-md border px-2 py-1 text-[10px] font-semibold"
                  style={{
                    background: fmt === f ? PURPLE.bgSoft : "var(--elevated)",
                    borderColor: fmt === f ? PURPLE.icon + "44" : "var(--border2)",
                    color: fmt === f ? PURPLE.text : txt3,
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-0.5 text-[9px]" style={{ color: txt3 }}>
            <Glyph e="💡" /> DST works with most machines. We convert to any format free.
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className="flex-shrink-0 text-[9px] font-bold uppercase tracking-wider"
              style={{ color: "#16A34A" }}
            >
              Turnaround FREE
            </span>
            <div className="flex gap-1">
              {TURNS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTurn(t.id)}
                  className="cursor-pointer rounded-md border px-2 py-1 text-[10px] font-semibold"
                  style={{
                    background: turn === t.id ? PURPLE.bgSoft : "var(--elevated)",
                    borderColor: turn === t.id ? PURPLE.icon + "44" : "var(--border2)",
                    color: turn === t.id ? PURPLE.text : txt3,
                  }}
                >
                  <Glyph e={t.icon} /> {t.time}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Upload progress bar */}
        {isUploading && (
          <div
            className="mb-2 rounded-xl border p-2.5"
            style={{ background: "rgba(37,99,235,0.04)", borderColor: "rgba(37,99,235,0.2)" }}
          >
            <div className="mb-1 flex items-center justify-between">
              <span
                className="flex items-center gap-1.5 text-[11px] font-semibold"
                style={{ color: "#2563EB" }}
              >
                <Loader2 size={12} className="animate-spin" /> Uploading… {uploadProgress}%
              </span>
              <button
                onClick={() => abortRef.current?.abort()}
                className="cursor-pointer rounded border-none bg-transparent px-1.5 py-0.5 text-[10px] font-semibold"
                style={{ color: "#B91C1C" }}
              >
                Cancel
              </button>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full"
              style={{ background: "var(--elevated)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${uploadProgress}%`,
                  background: "#2563EB",
                }}
              />
            </div>
          </div>
        )}

        {/* Submit */}
        <button
          onClick={placeOrder}
          disabled={busy || !sel || !designName.trim() || files.length === 0}
          className="w-full cursor-pointer rounded-xl border-none py-3.5 text-[14px] font-bold text-white transition-all active:scale-[0.98] disabled:opacity-40"
          style={{
            background: canSubmit ? "#2563EB" : "var(--border2)",
            boxShadow: canSubmit ? "0 6px 24px rgba(37,99,235,0.3)" : "none",
          }}
        >
          {busy && !isUploading
            ? "Placing…"
            : isUploading
              ? "Uploading…"
              : !sel
                ? "Select a tier"
                : !designName.trim()
                  ? "Enter design name"
                  : files.length === 0
                    ? "Upload artwork"
                    : `Place Order · ${displayCredits} credit${displayCredits !== 1 ? "s" : ""}${displayExtra > 0 ? " + " + displayExtra + " extra" : ""}`}
        </button>
        <div className="mt-1.5 space-y-0.5 text-center">
          {sel && (
            <p className="text-[10px]" style={{ color: txt3 }}>
              ⏱ Delivery: <strong style={{ color: txt }}>{selTurn?.time || "24h"}</strong> · Pay
              only when satisfied
            </p>
          )}
          <p className="text-[10px]" style={{ color: txt3, fontStyle: "italic" }}>
            Thread-by-thread precision · Free revisions · All formats included
          </p>
        </div>
      </div>
    </div>
  );
}

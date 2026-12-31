// @ts-nocheck
"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Field, INPUT, TEXTAREA } from "@/components/portals/FormParts";
import { PLAN_CONFIG, getCreditCost } from "@/lib/plans";
import {
  ArtworkPicker,
  BIG_BUTTON,
  CARD,
  FORMATS,
  Missing,
  SizePicker,
  SpeedPicker,
  UploadBar,
  readyIn,
  type Tier,
} from "./OrderParts";

const credits = (n: number) => `${n} ${n === 1 ? "credit" : "credits"}`;

interface Props {
  tiers: Tier[];
  subscription: any;
  creditBalance: number;
  designName: string;
  notes: string;
}

export function QuickOrder({
  tiers,
  subscription,
  creditBalance,
  designName: firstName,
  notes: firstNotes,
}: Props) {
  const router = useRouter();
  const [sel, setSel] = useState<Tier | null>(null);
  const [turn, setTurn] = useState("standard");
  const [fmt, setFmt] = useState("DST");
  const [designName, setDesignName] = useState(firstName);
  const [notes, setNotes] = useState(firstNotes);
  const [w, setW] = useState("");
  const [h, setH] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [missing, setMissing] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  // Stable per submission so a double-click or a retry reuses one order.
  const idemKeyRef = useRef<string | null>(null);

  const isBig = !!sel?.is_big_design;
  const qty = Math.max(1, parseInt(quantity) || 1);
  const costOf = (t: Tier) => getCreditCost(subscription.plan, !!t.is_big_design, t.credit_cost);
  const needed = sel ? costOf(sel) * qty : 0;
  const subRemaining =
    subscription.designs_total -
    subscription.designs_used +
    (subscription.designs_rolled_over || 0);
  const available = Math.max(0, subRemaining) + creditBalance;

  function pickFiles(next: File[]) {
    setMissing(null);
    setFiles(next);
    // The file name is a good first guess for the design name.
    if (!designName.trim() && next[0]) {
      setDesignName(
        next[0].name
          .replace(/\.[^.]+$/, "")
          .replace(/[_\-\s]+/g, " ")
          .trim()
          .slice(0, 50)
      );
    }
  }

  async function placeOrder() {
    const problem = !sel
      ? "Choose a size first."
      : files.length === 0
        ? "Add your artwork first."
        : !designName.trim()
          ? "Give your design a name."
          : !w !== !h
            ? "Enter both width and height, or leave both empty."
            : needed > available
              ? `This order needs ${credits(needed)} and you have ${available}.`
              : null;
    setMissing(problem);
    if (problem) return;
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
      toast.success("Order placed");
      router.push(`/client/my-orders/${order.id}`);
    } catch (err: any) {
      toast.error(err?.message || "Error");
    } finally {
      setBusy(false);
      setUploadProgress(0);
      abortRef.current = null;
    }
  }

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <form
        noValidate
        className="mx-auto w-full max-w-[720px] space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          placeOrder();
        }}
      >
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-[var(--txt2)]">
          <span>
            <strong className="num text-lg text-[var(--txt)]">{available}</strong>{" "}
            {available === 1 ? "credit" : "credits"} left on your{" "}
            {PLAN_CONFIG[subscription.plan]?.label ?? subscription.plan} plan
          </span>
          <Link
            href="/client/subscribe#extra-credits"
            className="inline-flex min-h-[44px] items-center font-semibold text-[#2563EB]"
          >
            Get more credits
          </Link>
        </p>
        <div className={CARD}>
          <SizePicker
            tiers={tiers}
            value={sel?.id ?? null}
            onPick={(t) => {
              setMissing(null);
              setSel(t);
            }}
            cost={(t) => credits(costOf(t))}
          />
        </div>
        <div className={CARD}>
          <ArtworkPicker files={files} onChange={pickFiles} />
          <Field label="Design name">
            <input
              value={designName}
              onChange={(e) => setDesignName(e.target.value)}
              placeholder="School logo"
              className={INPUT}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Width, inches">
              <input
                value={w}
                onChange={(e) => setW(e.target.value)}
                type="number"
                step="0.1"
                min="0"
                inputMode="decimal"
                placeholder="3.5"
                className={INPUT}
              />
            </Field>
            <Field label="Height, inches">
              <input
                value={h}
                onChange={(e) => setH(e.target.value)}
                type="number"
                step="0.1"
                min="0"
                inputMode="decimal"
                placeholder="3.5"
                className={INPUT}
              />
            </Field>
          </div>
          <Field label="Where does it go?">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Left chest on a polo"
              className={TEXTAREA}
            />
          </Field>
          <SpeedPicker value={turn} onChange={setTurn} isBig={isBig} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="File format">
              <select value={fmt} onChange={(e) => setFmt(e.target.value)} className={INPUT}>
                {FORMATS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </Field>
            <Field label="Quantity">
              <input
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                type="number"
                min="1"
                inputMode="numeric"
                className={INPUT}
              />
            </Field>
          </div>
        </div>
        {busy && uploadProgress > 0 && (
          <UploadBar progress={uploadProgress} onCancel={() => abortRef.current?.abort()} />
        )}
        <Missing>{missing}</Missing>
        <button type="submit" disabled={busy} className={BIG_BUTTON}>
          {busy ? "Placing your order…" : `Place order${sel ? `, ${credits(needed)}` : ""}`}
        </button>
        {sel && (
          <p className="text-center text-[13px] text-[var(--txt2)]">
            Ready in about {readyIn(turn, isBig)}. Changes are free.
          </p>
        )}
      </form>
    </div>
  );
}

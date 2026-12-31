// @ts-nocheck
"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { readReorder } from "@/lib/upsell";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { useCoupon } from "@/hooks/use-coupon";
import { BTN } from "@/components/portals/ListTools";
import { cn } from "@/lib/utils";
import { QuickOrder } from "./QuickOrder";
import { StepArtwork, StepConfirm, StepDesign, type Draft } from "./OrderSteps";

const STEPS = ["Design", "Artwork", "Check"];

/** Customers with a plan order on one page and pay with credits. Everyone else gets the steps. */
export function NewOrderWizard({ tiers, subscription, creditBalance, planPrices }: any) {
  // Arriving from "Use this artwork again" on a delivered order.
  const reorder = readReorder(useSearchParams());
  const reorderNote = reorder.from ? `Same artwork as order ${reorder.from}.` : "";
  // The service they asked for comes first. They still choose the size.
  const sorted = [...tiers].sort(
    (a, b) => Number(b.category === reorder.category) - Number(a.category === reorder.category)
  );
  const shared = { tiers: sorted, designName: reorder.designName, notes: reorderNote };
  return subscription ? (
    <QuickOrder {...shared} subscription={subscription} creditBalance={creditBalance} />
  ) : (
    <OrderSteps {...shared} planPrices={planPrices} />
  );
}

function OrderSteps({ tiers, designName: firstName, notes: firstNotes, planPrices }: any) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<Draft>({
    tier: null,
    designName: firstName,
    files: [],
    width: "",
    height: "",
    notes: firstNotes,
    turn: "standard",
    format: "DST",
    extras: [],
    quantity: "1",
    stitchCount: "",
    colors: "",
    instructions: "",
  });
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  // Stable per submission, cleared once the order exists, so a double-click or a
  // retry after a dropped connection reuses the same order instead of creating two.
  const idemKeyRef = useRef<string | null>(null);
  const coupon = useCoupon(1);
  const { appliedCoupon, visitorId } = coupon;
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    top.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);

  const { tier: sel, designName, files, width: w, height: h } = draft;
  const qty = Math.max(1, parseInt(draft.quantity) || 1);
  const totalPrice = Number(sel?.price || 0) * qty;

  async function placeOrder() {
    if (!sel) {
      toast.error("Choose a size first");
      return;
    }
    if (!designName.trim()) {
      toast.error("Enter a design name");
      return;
    }
    if (files.length === 0) {
      toast.error("Add your artwork first");
      return;
    }
    if ((w && !h) || (!w && h)) {
      toast.error("Enter both width and height, or leave both");
      return;
    }
    setBusy(true);
    setUploadProgress(0);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      // The order is created server-side. Price, deadline and the team
      // notification are all decided there from data this browser cannot forge —
      // the insert used to happen here, with the price this component computed,
      // and the notification was a separate call a closed tab would skip.
      const createRes = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_tier_id: sel.id,
          turnaround: draft.turn,
          output_format: draft.format,
          additional_formats: draft.extras,
          width_inches: w || null,
          height_inches: h || null,
          color_count: draft.colors || null,
          placement_notes: draft.notes,
          design_name: designName,
          stitch_count: draft.stitchCount || null,
          instructions: draft.instructions || null,
          quantity: qty,
          coupon_code: appliedCoupon?.code ?? null,
          visitor_id: visitorId ?? null,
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
      idemKeyRef.current = null; // consumed — a later order is a new one

      if (controller.signal.aborted) return;

      // Upload with progress via XHR
      const uploadResult = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/upload/artwork");
        // No deadline meant a stalled connection left the customer on an
        // "Uploading… N%" bar forever — none of load/error/abort ever fires.
        // The order already exists by this point, so the message has to say
        // what to do rather than just "failed".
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
        // Do NOT cancel silently. The order is real and the team has already been
        // notified; the artwork is what is missing. Cancelling here used to leave
        // a dead order nobody was told about (and if the cancel write itself
        // failed, a live order with no files). This way someone owns it, and the
        // SLA monitor covers it because it stays in `submitted`.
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
    <div ref={top} className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-[720px]">
        <nav aria-label="Order steps" className="mb-4 flex items-center gap-3">
          {step > 1 && (
            <button type="button" disabled={busy} onClick={() => setStep(step - 1)} className={BTN}>
              <ArrowLeft size={15} aria-hidden="true" /> Back
            </button>
          )}
          <ol className="grid flex-1 grid-cols-3 gap-2">
            {STEPS.map((label, i) => (
              <li
                key={label}
                aria-current={step === i + 1 ? "step" : undefined}
                className={cn(
                  "border-t-[3px] pt-1.5 text-[13px]",
                  i + 1 <= step ? "border-[#2563EB]" : "border-[var(--border2)]",
                  step === i + 1 ? "font-semibold text-[var(--txt)]" : "text-[var(--txt2)]"
                )}
              >
                {i + 1}. {label}
              </li>
            ))}
          </ol>
        </nav>
        {step === 1 && (
          <StepDesign
            tiers={tiers}
            draft={draft}
            set={set}
            total={totalPrice}
            onNext={() => setStep(2)}
          />
        )}
        {step === 2 && <StepArtwork draft={draft} set={set} onNext={() => setStep(3)} />}
        {step === 3 && (
          <StepConfirm
            draft={draft}
            qty={qty}
            total={totalPrice}
            coupon={coupon}
            planPrices={planPrices}
            busy={busy}
            progress={uploadProgress}
            onCancelUpload={() => abortRef.current?.abort()}
            onPlace={placeOrder}
          />
        )}
      </div>
    </div>
  );
}

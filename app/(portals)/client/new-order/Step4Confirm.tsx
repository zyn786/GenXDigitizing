// @ts-nocheck
import { formatCurrency } from "@/lib/utils";
import { ArrowRight, ArrowLeft, X } from "lucide-react";
import { CouponInput } from "@/components/marketing/CouponInput";
import { bestPlan } from "@/lib/upsell";
import type { Coupon } from "@/types/coupon";

const txt = "var(--txt)",
  txt2 = "var(--txt2)",
  txt3 = "var(--txt3)";
const GREEN = {
  bg: "#10B981",
  bgSoft: "rgba(16,185,129,0.08)",
  border: "rgba(16,185,129,0.25)",
  icon: "#059669",
  text: "#047857",
};

function Row({ k, v, c }: { k: string; v: string; c?: string }) {
  return (
    <div
      className="flex justify-between py-1.5 text-[13px]"
      style={{ borderBottom: "1px solid var(--border)" }}
    >
      <span style={{ color: "var(--txt3)" }}>{k}</span>
      <span className="font-bold" style={{ color: c || "var(--txt)" }}>
        {v}
      </span>
    </div>
  );
}

export function Step4Confirm({
  sel,
  serviceName,
  selTurn,
  fmt,
  extras,
  designName,
  files,
  w,
  h,
  col,
  notes,
  qty,
  stitchCount,
  instructions,
  totalPrice,
  busy,
  placeOrder,
  setStep,
  couponCode,
  setCouponCode,
  appliedCoupon,
  discount,
  isApplying,
  couponError,
  applyCoupon,
  removeCoupon,
  uploadProgress,
  abortRef,
}: any) {
  const effectiveTotal =
    appliedCoupon && discount > 0 ? Math.max(0, totalPrice - discount * qty) : totalPrice;

  // Plan credits are one per standard design; big designs use more, so no
  // comparison is offered for them.
  const plan =
    sel && !sel.is_big_design && Number(sel.credit_cost || 1) === 1
      ? bestPlan(qty, Number(sel.price))
      : null;
  const planBeatsTotal =
    plan && plan.extra === 0 && plan.monthlyCost < effectiveTotal ? plan : null;

  const isUploading = busy && uploadProgress > 0;

  return (
    <div
      className="rounded-xl p-4 sm:p-5"
      style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
    >
      <h3 className="mb-3 font-syne text-sm font-bold" style={{ color: txt }}>
        Confirm your order
      </h3>

      {/* ═══ COUPON ═════════════════ */}
      <div className="mb-4">
        <CouponInput
          value={couponCode}
          onChange={setCouponCode}
          onApply={applyCoupon}
          onRemove={removeCoupon}
          appliedCoupon={appliedCoupon}
          discount={discount}
          isApplying={isApplying}
          error={couponError}
        />
      </div>

      <div
        className="mb-4 rounded-xl p-3.5"
        style={{ background: "var(--elevated)", border: "1px solid var(--border)" }}
      >
        <p className="mb-2 text-[12px] font-bold" style={{ color: txt3 }}>
          Order Summary
        </p>
        <Row k="Service" v={serviceName || sel?.label} />
        <Row k="Turnaround" v={selTurn?.icon + " " + selTurn?.label} />
        <Row k="Format" v={fmt} />
        {extras.length > 0 && <Row k="Extra formats" v={extras.join(", ")} />}
        <Row k="Design name" v={designName || "—"} />
        <Row k="Dimensions" v={w + '" × ' + h + '"' + (col ? " · " + col + " colors" : "")} />
        <Row k="Files" v={files.length + " artwork file(s)"} />
        <Row k="Notes" v={notes || "—"} />
        {qty > 1 && <Row k="Quantity" v={"" + qty} />}
        {stitchCount && <Row k="Stitch count" v={stitchCount} />}
        {instructions && <Row k="Instructions" v={instructions} />}
        {qty > 1 && (
          <Row k="Unit Price" v={formatCurrency(Number(sel?.price || 0)) + " × " + qty} />
        )}
        {appliedCoupon && discount > 0 && (
          <Row
            k={`Discount (${appliedCoupon.code})`}
            v={"- $" + (discount * qty).toFixed(2)}
            c={GREEN.text}
          />
        )}
      </div>

      {/* Upload progress bar */}
      {isUploading && (
        <div
          className="mb-4 rounded-xl border p-3"
          style={{ background: "rgba(37,99,235,0.04)", borderColor: "rgba(37,99,235,0.2)" }}
        >
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[12px] font-semibold" style={{ color: "#2563EB" }}>
              Uploading artwork… {uploadProgress}%
            </span>
            <button
              onClick={() => abortRef?.current?.abort()}
              className="flex cursor-pointer items-center gap-1 rounded-lg border-none bg-transparent px-2 py-1 text-[12px] font-semibold transition-colors"
              style={{ color: "#B91C1C" }}
            >
              <X size={12} /> Cancel
            </button>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full"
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

      <div
        className="mb-4 flex items-center justify-between rounded-xl p-3.5"
        style={{ background: GREEN.bgSoft, border: "1px solid " + GREEN.border }}
      >
        <div>
          <span className="text-[13px] font-bold" style={{ color: txt }}>
            Total{qty > 1 ? " (" + qty + " items)" : " "}
          </span>
          <br />
          <span className="text-[12px]" style={{ color: txt3 }}>
            All turnaround speeds free · Unlimited revisions
          </span>
        </div>
        <span className="font-syne text-2xl font-bold" style={{ color: GREEN.text }}>
          {formatCurrency(effectiveTotal)}
        </span>
      </div>
      {planBeatsTotal && !busy && (
        <p className="mb-4 rounded-xl border border-dashed border-[var(--border3)] p-3.5 text-[13px] text-[var(--txt2)]">
          The {planBeatsTotal.label} plan covers {planBeatsTotal.included} standard designs for{" "}
          <strong style={{ color: txt }}>${planBeatsTotal.monthlyCost} a month</strong>, $
          {(effectiveTotal - planBeatsTotal.monthlyCost).toFixed(2)} less than this order.{" "}
          <a
            href="/client/subscribe"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#2563EB]"
          >
            See the plan
          </a>
        </p>
      )}
      <div className="flex gap-2">
        <button
          onClick={() => setStep(3)}
          disabled={busy}
          className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-3 text-[14px] font-medium sm:text-[13px]"
          style={{
            background: "var(--elevated)",
            color: busy ? txt3 : txt2,
            borderColor: "var(--border2)",
            cursor: busy ? "not-allowed" : "pointer",
          }}
        >
          <ArrowLeft size={15} /> Back
        </button>
        <button
          onClick={placeOrder}
          disabled={busy}
          className="flex-[2] cursor-pointer rounded-xl border-none py-3 text-[14px] font-semibold text-white transition-all active:scale-[0.98] sm:text-[13px]"
          style={{
            background: busy ? "var(--border2)" : GREEN.bg,
            cursor: busy ? "not-allowed" : "pointer",
          }}
        >
          {busy && !isUploading
            ? "Placing Order…"
            : busy
              ? "Uploading…"
              : "Place order for " + formatCurrency(effectiveTotal)}
        </button>
      </div>
    </div>
  );
}

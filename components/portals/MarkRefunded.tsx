"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { decodePayment } from "@/lib/payments/method";

/** Staff dialog for money that was already sent back outside the site. */
export function MarkRefunded({
  invoice,
  paypalAuto,
  onClose,
  onDone,
}: {
  invoice: {
    id: string;
    invoice_number: string;
    amount: number | string;
    notes?: string | null;
    order_id?: string | null;
    payoneer_ref?: string | null;
  };
  /** PayPal checkout is on, so refunds made in PayPal arrive by themselves. */
  paypalAuto: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const paypal = paypalAuto && decodePayment(invoice.payoneer_ref)?.label === "PayPal";
  const notes = invoice.notes ?? "";
  const effect = /^Extra credits:/i.test(notes)
    ? "Unused credits from this pack will be removed."
    : /^Subscription/i.test(notes)
      ? "The plan will end, unless a later month is paid."
      : invoice.order_id
        ? "The customer will no longer be able to download the files for this order."
        : null;

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "refunded" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save. Please try again.");
      toast.success("Invoice marked refunded.", {
        description: json.changes?.length ? json.changes.join(" ") : undefined,
        duration: 10_000,
      });
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save. Please try again.");
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="mark-refunded-title"
      className="m-auto w-[calc(100vw-32px)] max-w-[420px] rounded-2xl border-0 bg-[var(--surface)] p-6 text-[var(--txt)] shadow-2xl backdrop:bg-black/50"
    >
      <form onSubmit={save}>
        <h2 id="mark-refunded-title" className="font-syne text-xl font-bold">
          Mark as refunded
        </h2>
        <p className="num mt-1 text-sm text-[var(--txt2)]">
          {invoice.invoice_number}, ${Number(invoice.amount).toFixed(2)}
        </p>
        <p className="mt-4 text-sm font-semibold">
          {paypal
            ? "This does not send any money. Refund it in PayPal instead, and this invoice updates by itself."
            : "This does not send any money. Send the refund first, then mark it here."}
        </p>
        <p className="mt-2 text-sm text-[var(--txt2)]">
          {effect} The customer is notified. This cannot be undone.
        </p>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="min-h-[44px] flex-1 rounded-lg border border-[var(--border2)] text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] flex-1 rounded-lg bg-[#B91C1C] text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving" : "Mark as refunded"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

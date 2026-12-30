"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MANUAL_METHODS, PAYMENT_METHODS } from "@/lib/payments/method";

/** Staff dialog for a payment that arrived outside PayPal checkout. */
export function RecordPayment({
  invoice,
  reported,
  onClose,
  onDone,
}: {
  invoice: { id: string; invoice_number: string; amount: number | string };
  reported: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [method, setMethod] = useState<string>(MANUAL_METHODS[0]);
  const [reference, setReference] = useState(
    reported && reported !== "no reference given" ? reported : ""
  );
  const [saving, setSaving] = useState(false);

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
        body: JSON.stringify({ status: "paid", method, reference }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save. Please try again.");
      toast.success("Payment recorded. The customer gets a receipt.");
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
      aria-labelledby="record-payment-title"
      className="m-auto w-[calc(100vw-32px)] max-w-[420px] rounded-2xl border-0 bg-[var(--surface)] p-6 text-[var(--txt)] shadow-2xl backdrop:bg-black/50"
    >
      <form onSubmit={save}>
        <h2 id="record-payment-title" className="font-syne text-xl font-bold">
          Record a payment
        </h2>
        <p className="num mt-1 text-sm text-[var(--txt2)]">
          {invoice.invoice_number}, ${Number(invoice.amount).toFixed(2)}
        </p>
        {reported !== null && (
          <p className="mt-3 rounded-lg bg-[var(--blue-light)] p-3 text-[13px] text-[var(--blue-text)]">
            The customer says they paid: {reported}
          </p>
        )}
        <label className="input-label mt-5" htmlFor="rp-method">
          How they paid
        </label>
        <select
          id="rp-method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="input"
        >
          {MANUAL_METHODS.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_METHODS[m]}
            </option>
          ))}
        </select>
        <label className="input-label mt-4" htmlFor="rp-ref">
          Reference (optional)
        </label>
        <input
          id="rp-ref"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          maxLength={120}
          className="input"
        />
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
            className="min-h-[44px] flex-1 rounded-lg bg-[#15803D] text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving" : "Mark as paid"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

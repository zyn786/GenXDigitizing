"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Download, Landmark, Lock, Receipt, X } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { decodePayment, reportedPayment } from "@/lib/payments/method";
import { whatsappLink } from "@/lib/site-config";
import { customPayLink, linkForAmount } from "@/lib/payments/link";
import type { PaymentOptions } from "@/lib/payments/options";

export interface ClientInvoice {
  id: string;
  invoice_number: string;
  amount: number | string;
  currency: string | null;
  status: string;
  notes: string | null;
  payoneer_ref: string | null;
  payoneer_checkout_url: string | null;
  paid_at: string | null;
  created_at: string;
  title: string;
  orderNumber: string | null;
}

const STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: "Paid", className: "bg-[#E9F8EF] text-[#15803D]" },
  pending: { label: "Unpaid", className: "bg-[#FFF3E8] text-[#C2410C]" },
  failed: { label: "Failed", className: "bg-[#FDECEC] text-[#B91C1C]" },
  refunded: { label: "Refunded", className: "bg-[#EEF1F5] text-[#475569]" },
};
const isDue = (i: ClientInvoice) => i.status === "pending" || i.status === "failed";

const NOTICE: Record<string, { title: string; body: string; ok: boolean }> = {
  success: {
    ok: true,
    title: "Payment received. Thank you.",
    body: "Your receipt is on its way by email. Files for delivered orders are ready to download.",
  },
  pending: {
    ok: true,
    title: "PayPal is still confirming your payment",
    body: "Please do not pay again. This page updates when it is confirmed.",
  },
  cancelled: {
    ok: false,
    title: "Payment cancelled",
    body: "You were not charged. You can pay whenever you are ready.",
  },
  failed: {
    ok: false,
    title: "The payment did not go through",
    body: "Try again, choose another way to pay, or message us and we will help.",
  },
};

export function ClientInvoicesUI({
  invoices,
  options,
  paymentStatus,
  focusId,
}: {
  invoices: ClientInvoice[];
  options: PaymentOptions;
  paymentStatus: string | null;
  focusId: string | null;
}) {
  const [notice, setNotice] = useState(paymentStatus ? (NOTICE[paymentStatus] ?? null) : null);
  const due = invoices
    .filter(isDue)
    .sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId));
  const history = invoices.filter((i) => !isDue(i));
  const total = due.reduce((s, i) => s + Number(i.amount), 0);

  // A reload must not show an old result again.
  useEffect(() => {
    if (window.location.search) window.history.replaceState({}, "", window.location.pathname);
  }, []);

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-[860px]">
        {notice && (
          <div
            role="status"
            className={`mb-5 flex items-start gap-3 rounded-xl p-4 ${notice.ok ? "bg-[#E9F8EF]" : "bg-[#FFF3E8]"}`}
          >
            <div className="flex-1">
              <p className={`font-semibold ${notice.ok ? "text-[#15803D]" : "text-[#C2410C]"}`}>
                {notice.title}
              </p>
              <p className="mt-0.5 text-[13px] text-[var(--txt2)]">{notice.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setNotice(null)}
              className="flex h-11 w-11 items-center justify-center text-[var(--txt2)]"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {invoices.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[var(--border3)] px-6 py-16 text-center">
            <Receipt size={26} className="mx-auto mb-3 text-[var(--txt3)]" aria-hidden="true" />
            <p className="font-syne text-lg font-bold">No invoices yet</p>
            <p className="mt-1 text-sm text-[var(--txt2)]">
              One appears here when your design is ready.
            </p>
          </div>
        )}

        {due.length > 0 && (
          <section aria-labelledby="due-heading" className="mb-10">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2 id="due-heading" className="font-syne text-xl font-bold">
                To pay
              </h2>
              {due.length > 1 && (
                <p className="num text-sm text-[var(--txt2)]">
                  {due.length} invoices, {formatCurrency(total)}
                </p>
              )}
            </div>
            <div className="space-y-4">
              {due.map((inv) => (
                <DueInvoice key={inv.id} inv={inv} options={options} focus={inv.id === focusId} />
              ))}
            </div>
          </section>
        )}

        {history.length > 0 && (
          <section aria-labelledby="history-heading">
            <h2 id="history-heading" className="mb-3 font-syne text-xl font-bold">
              History
            </h2>
            <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              {history.map((inv) => {
                const paid = decodePayment(inv.payoneer_ref);
                const s = STATUS[inv.status] ?? {
                  label: inv.status,
                  className: "bg-[#EEF1F5] text-[#475569]",
                };
                return (
                  <li key={inv.id} className="flex items-center gap-3 p-4 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{inv.title}</p>
                      <p className="mt-0.5 text-[13px] text-[var(--txt2)]">
                        {[
                          inv.invoice_number,
                          formatDate(inv.paid_at ?? inv.created_at),
                          inv.status === "paid" && paid?.label,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <span
                      className={`hidden rounded-full px-2.5 py-1 text-xs font-semibold sm:inline ${s.className}`}
                    >
                      {s.label}
                    </span>
                    <p className="num font-syne text-lg font-bold">
                      {formatCurrency(Number(inv.amount))}
                    </p>
                    <a
                      href={`/api/invoices/${inv.id}/pdf`}
                      aria-label={`Download ${inv.invoice_number}`}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--txt2)] hover:bg-[var(--elevated)]"
                    >
                      <Download size={17} />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function DueInvoice({
  inv,
  options,
  focus,
}: {
  inv: ClientInvoice;
  options: PaymentOptions;
  focus: boolean;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const otherLink = customPayLink(inv.payoneer_checkout_url);
  const [starting, setStarting] = useState(false);
  const [showManual, setShowManual] = useState(
    Boolean(options.paypalLink) || (!options.paypal && !otherLink)
  );
  const [reference, setReference] = useState("");
  const [sending, setSending] = useState(false);
  const reported = reportedPayment(inv.notes);
  const amount = formatCurrency(Number(inv.amount));

  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ block: "center" });
  }, [focus]);

  async function payWithPayPal() {
    setStarting(true);
    try {
      const res = await fetch(`/api/invoices/${inv.id}/pay`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url)
        throw new Error(json.error || "PayPal did not open. Please try again.");
      window.location.assign(json.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "PayPal did not open. Please try again.");
      setStarting(false);
    }
  }

  async function report(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch(`/api/invoices/${inv.id}/report-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not send. Please try again.");
      toast.success("Thanks. We will check it and send your receipt.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      ref={ref}
      className={`rounded-2xl border bg-[var(--surface)] p-5 sm:p-6 ${
        focus ? "border-[var(--blue)] ring-2 ring-[#2563EB]/20" : "border-[var(--border2)]"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-syne text-lg font-bold leading-snug">{inv.title}</p>
          <p className="mt-1 text-[13px] text-[var(--txt2)]">
            {[inv.invoice_number, inv.orderNumber].filter(Boolean).join(" · ")}
          </p>
        </div>
        <p className="num flex-shrink-0 font-syne text-3xl font-extrabold leading-none">{amount}</p>
      </div>

      {reported !== null ? (
        <p className="mt-5 rounded-xl bg-[var(--blue-light)] p-4 text-sm text-[var(--blue-text)]">
          <strong>We are checking your payment.</strong> You will get a receipt by email when it is
          confirmed.
        </p>
      ) : (
        <>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            {options.paypal && (
              <button
                type="button"
                onClick={payWithPayPal}
                disabled={starting}
                className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#FFC439] px-6 text-[15px] font-bold text-[#111827] hover:bg-[#F5B921] disabled:opacity-60 sm:min-w-[260px]"
              >
                <Lock size={15} aria-hidden="true" />
                {starting ? "Opening PayPal" : `Pay ${amount} with PayPal`}
              </button>
            )}
            {options.paypalLink && (
              <a
                href={linkForAmount(options.paypalLink, Number(inv.amount), inv.currency)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#FFC439] px-6 text-[15px] font-bold text-[#111827] no-underline hover:bg-[#F5B921] sm:min-w-[260px]"
              >
                <Lock size={15} aria-hidden="true" /> Pay {amount} with PayPal
              </a>
            )}
            {otherLink && (
              <a
                href={otherLink}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex min-h-[52px] flex-1 items-center justify-center rounded-lg px-6 text-[15px] font-semibold no-underline ${
                  options.paypal || options.paypalLink
                    ? "border border-[var(--border2)] text-[var(--txt)] hover:bg-[var(--elevated)]"
                    : "bg-[var(--blue)] text-white hover:bg-[var(--blue-dark)]"
                }`}
              >
                Open payment link
              </a>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 text-[13px]">
            {!showManual && (
              <button
                type="button"
                onClick={() => setShowManual(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[var(--blue)]"
              >
                <Landmark size={15} aria-hidden="true" /> Pay by transfer
              </button>
            )}
            <a
              href={`/api/invoices/${inv.id}/pdf`}
              className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[var(--txt2)] no-underline hover:text-[var(--txt)]"
            >
              <Download size={15} aria-hidden="true" /> Invoice PDF
            </a>
          </div>

          {showManual && (
            <div className="mt-2 rounded-xl border border-dashed border-[var(--border3)] p-4">
              {options.paypalLink && (
                <>
                  <p className="text-sm font-semibold">Paying with PayPal</p>
                  <ol className="mb-3 mt-1.5 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-[var(--txt2)]">
                    <li>
                      Send exactly{" "}
                      <strong className="text-[var(--txt)]">
                        {amount} {inv.currency ?? "USD"}
                      </strong>
                      .
                    </li>
                    <li>
                      Write <strong className="text-[var(--txt)]">{inv.invoice_number}</strong> in
                      the PayPal note.
                    </li>
                    <li>Come back here and press &quot;I have paid&quot;.</li>
                  </ol>
                  <p className="text-[13px] text-[var(--txt2)]">
                    We confirm each payment by hand, then send your receipt.{" "}
                    <a
                      href="/terms-and-conditions#payment"
                      target="_blank"
                      className="font-semibold text-[var(--blue)]"
                    >
                      Payment rules
                    </a>
                  </p>
                </>
              )}
              {options.manual ? (
                <div
                  className={options.paypalLink ? "mt-4 border-t border-[var(--border)] pt-4" : ""}
                >
                  <p className="text-sm font-semibold">Send {amount} to</p>
                  <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-[var(--txt2)]">
                    {options.manual}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(`${options.manual}\nReference: ${inv.invoice_number}`)
                        .then(() => toast.success("Copied"))
                        .catch(() => toast.error("Could not copy"))
                    }
                    className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-[var(--blue)]"
                  >
                    <Copy size={14} aria-hidden="true" /> Copy details
                  </button>
                  <p className="text-[13px] text-[var(--txt2)]">
                    Use <strong className="text-[var(--txt)]">{inv.invoice_number}</strong> as the
                    payment reference.
                  </p>
                </div>
              ) : options.paypalLink ? null : (
                <p className="text-sm text-[var(--txt2)]">
                  <a
                    href={whatsappLink(
                      `Hi, how do I pay invoice ${inv.invoice_number} by transfer?`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[var(--blue)]"
                  >
                    Message us
                  </a>{" "}
                  for transfer details. Already sent it? Tell us below.
                </p>
              )}
              <form
                onSubmit={report}
                className="mt-4 flex flex-col gap-2 border-t border-[var(--border)] pt-4 sm:flex-row"
              >
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  aria-label={
                    options.paypalLink
                      ? "PayPal transaction ID"
                      : "Transfer reference or sender name"
                  }
                  placeholder={
                    options.paypalLink
                      ? "PayPal transaction ID"
                      : "Transfer reference or sender name"
                  }
                  maxLength={80}
                  className="input flex-1"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[var(--ink)] px-5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  <Check size={15} aria-hidden="true" /> {sending ? "Sending" : "I have paid"}
                </button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}

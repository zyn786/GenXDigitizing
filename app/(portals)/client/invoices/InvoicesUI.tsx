"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, Copy, Download, Landmark, Lock, X } from "lucide-react";
import { INPUT } from "@/components/portals/FormParts";
import { BTN, EmptyNote, Tag, type Tone } from "@/components/portals/ListTools";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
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

const STATUS: Record<string, { label: string; tone: Tone }> = {
  paid: { label: "Paid", tone: "green" },
  refunded: { label: "Refunded", tone: "gray" },
  cancelled: { label: "Cancelled", tone: "gray" },
};
const SHOW_FIRST = 10;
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
  const toPay = due.filter((i) => reportedPayment(i.notes) === null);
  const checking = due.filter((i) => reportedPayment(i.notes) !== null);
  const history = invoices.filter((i) => !isDue(i));
  const total = toPay.reduce((s, i) => s + Number(i.amount), 0);
  const [openId, setOpenId] = useState<string | null>(toPay[0]?.id ?? null);
  const [showAll, setShowAll] = useState(false);

  // A reload must not show an old result again.
  useEffect(() => {
    if (window.location.search) window.history.replaceState({}, "", window.location.pathname);
  }, []);

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-[860px] space-y-6">
        {notice && (
          <div
            role="status"
            className={`flex items-start gap-3 rounded-xl p-4 ${notice.ok ? "bg-[#E9F8EF]" : "bg-[#FFF3E8]"}`}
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
          <EmptyNote title="No invoices yet" body="One appears here when your design is ready." />
        )}

        {toPay.length > 0 && (
          <section aria-labelledby="due-heading">
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 id="due-heading" className="font-syne text-lg font-bold">
                To pay
              </h2>
              {toPay.length > 1 && (
                <p className="num text-sm text-[var(--txt2)]">
                  {toPay.length} invoices, {formatCurrency(total)}
                </p>
              )}
            </div>
            <div className="space-y-3">
              {toPay.map((inv) => (
                <DueInvoice
                  key={inv.id}
                  inv={inv}
                  options={options}
                  focus={inv.id === focusId}
                  open={inv.id === openId}
                  onToggle={() => setOpenId(inv.id === openId ? null : inv.id)}
                />
              ))}
            </div>
          </section>
        )}

        {checking.length > 0 && (
          <section aria-labelledby="checking-heading">
            <h2 id="checking-heading" className="font-syne text-lg font-bold">
              We are checking your payment
            </h2>
            <p className="mb-3 mt-0.5 text-sm text-[var(--txt2)]">
              Your receipt comes by email when it is confirmed. Please do not pay again.
            </p>
            <InvoiceList invoices={checking} />
          </section>
        )}

        {history.length > 0 && (
          <section aria-labelledby="history-heading">
            <h2 id="history-heading" className="mb-3 font-syne text-lg font-bold">
              Past invoices
            </h2>
            <InvoiceList invoices={showAll ? history : history.slice(0, SHOW_FIRST)} />
            {!showAll && history.length > SHOW_FIRST && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className={cn(BTN, "mt-3 w-full")}
              >
                Show all {history.length}
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function InvoiceList({ invoices }: { invoices: ClientInvoice[] }) {
  return (
    <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      {invoices.map((inv) => {
        const how = inv.status === "paid" ? decodePayment(inv.payoneer_ref)?.label : null;
        const state = STATUS[inv.status];
        return (
          <li key={inv.id} className="flex items-center gap-3 py-2.5 pl-4 pr-2 sm:pl-5 sm:pr-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{inv.title}</p>
              <p className="mt-0.5 text-[13px] text-[var(--txt2)]">
                {[inv.invoice_number, formatDate(inv.paid_at ?? inv.created_at), how]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="flex flex-shrink-0 flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-3">
              <p className="num min-w-[4rem] text-right text-base font-bold">
                {formatCurrency(Number(inv.amount))}
              </p>
              {state && <Tag tone={state.tone}>{state.label}</Tag>}
            </div>
            <a
              href={`/api/invoices/${inv.id}/pdf`}
              aria-label={`Download ${inv.invoice_number}`}
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-[var(--txt2)] hover:bg-[var(--elevated)]"
            >
              <Download size={17} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

const PAYPAL =
  "inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#FFC439] px-6 text-[15px] font-bold text-[#111827] no-underline hover:bg-[#F5B921] disabled:opacity-60";

const copy = (text: string) =>
  navigator.clipboard
    .writeText(text)
    .then(() => toast.success("Copied"))
    .catch(() => toast.error("Could not copy"));

/** One invoice to pay. Closed, it is one line; open, it holds everything needed to pay it. */
function DueInvoice({
  inv,
  options,
  focus,
  open,
  onToggle,
}: {
  inv: ClientInvoice;
  options: PaymentOptions;
  focus: boolean;
  open: boolean;
  onToggle: () => void;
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

  const link = options.paypalLink;
  return (
    <div
      ref={ref}
      className={cn(
        "overflow-hidden rounded-xl border bg-[var(--surface)]",
        open ? "border-[#2563EB]" : "border-[var(--border)]"
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug">{inv.title}</span>
          <span className="mt-0.5 block text-[13px] text-[var(--txt2)]">
            {[
              inv.invoice_number,
              inv.orderNumber,
              inv.status === "failed" && "Last payment did not go through",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className="num flex-shrink-0 text-xl font-bold">{amount}</span>
        <ChevronDown
          size={17}
          aria-hidden="true"
          className={cn(
            "flex-shrink-0 text-[var(--txt2)] transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-[var(--border)] px-4 py-4 sm:px-5">
          {link && (
            <p className="text-sm leading-relaxed text-[var(--txt2)]">
              Send exactly{" "}
              <strong className="text-[var(--txt)]">
                {amount} {inv.currency ?? "USD"}
              </strong>{" "}
              and write{" "}
              <button
                type="button"
                onClick={() => copy(inv.invoice_number)}
                aria-label={`Copy ${inv.invoice_number}`}
                className="inline-flex min-h-0 items-center gap-1 font-bold text-[var(--txt)] underline decoration-dotted underline-offset-4"
                style={{ minHeight: 0 }}
              >
                {inv.invoice_number}
                <Copy size={13} aria-hidden="true" />
              </button>{" "}
              in the PayPal note.
            </p>
          )}
          {(options.paypal || link || otherLink) && (
            <div className="flex flex-col gap-2.5 sm:flex-row">
              {options.paypal && (
                <button
                  type="button"
                  onClick={payWithPayPal}
                  disabled={starting}
                  className={PAYPAL}
                >
                  <Lock size={15} aria-hidden="true" />
                  {starting ? "Opening PayPal" : `Pay ${amount} with PayPal`}
                </button>
              )}
              {link && (
                <a
                  href={linkForAmount(link, Number(inv.amount), inv.currency)}
                  target="_blank"
                  rel="noreferrer"
                  className={PAYPAL}
                >
                  <Lock size={15} aria-hidden="true" /> Pay {amount} with PayPal
                </a>
              )}
              {otherLink && (
                <a
                  href={otherLink}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    "inline-flex min-h-[52px] flex-1 items-center justify-center rounded-lg px-6 text-[15px] font-semibold no-underline",
                    options.paypal || link
                      ? "border border-[var(--border2)] text-[var(--txt)] hover:bg-[var(--elevated)]"
                      : "bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                  )}
                >
                  Open payment link
                </a>
              )}
            </div>
          )}

          {showManual && options.manual && (
            <div className="rounded-lg border border-[var(--border)] p-4">
              <p className="text-sm font-semibold">
                {link ? `Or send ${amount} to` : `Send ${amount} to`}
              </p>
              <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-[var(--txt2)]">
                {options.manual}
              </p>
              <button
                type="button"
                onClick={() => copy(`${options.manual}\nReference: ${inv.invoice_number}`)}
                className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-[#2563EB]"
              >
                <Copy size={14} aria-hidden="true" /> Copy details
              </button>
              <p className="text-[13px] text-[var(--txt2)]">
                Use <strong className="text-[var(--txt)]">{inv.invoice_number}</strong> as the
                payment reference.
              </p>
            </div>
          )}
          {showManual && !options.manual && !link && (
            <p className="text-sm text-[var(--txt2)]">
              <a
                href={whatsappLink(`Hi, how do I pay invoice ${inv.invoice_number} by transfer?`)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#2563EB]"
              >
                Message us
              </a>{" "}
              for transfer details.
            </p>
          )}

          {showManual && (
            <form onSubmit={report}>
              <label
                htmlFor={`ref-${inv.id}`}
                className="mb-1.5 block text-[13px] font-medium text-[var(--txt)]"
              >
                {link
                  ? "Paid? Enter the PayPal transaction ID"
                  : "Paid? Enter the transfer reference or sender name"}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={`ref-${inv.id}`}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  maxLength={80}
                  className={cn(INPUT, "sm:flex-1")}
                />
                <button
                  type="submit"
                  disabled={sending}
                  className={cn(BTN, "min-h-[44px] px-5 text-sm")}
                >
                  {sending ? "Sending" : "I have paid"}
                </button>
              </div>
              <p className="mt-2 text-[13px] text-[var(--txt2)]">
                We check each payment by hand, then email your receipt.
              </p>
            </form>
          )}

          <div className="-my-2 flex flex-wrap items-center gap-x-5 text-[13px]">
            {!showManual && (
              <button
                type="button"
                onClick={() => setShowManual(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[#2563EB]"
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
            <a
              href="/terms-and-conditions#payment"
              target="_blank"
              className="inline-flex min-h-[44px] items-center font-semibold text-[var(--txt2)] no-underline hover:text-[var(--txt)]"
            >
              Payment rules
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

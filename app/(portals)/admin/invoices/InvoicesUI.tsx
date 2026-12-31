// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download } from "lucide-react";
import { toast } from "sonner";
import {
  BTN,
  BTN_PRIMARY,
  EmptyNote,
  FilterTabs,
  SearchBox,
  Tag,
} from "@/components/portals/ListTools";
import { MarkRefunded } from "@/components/portals/MarkRefunded";
import { RecordPayment } from "@/components/portals/RecordPayment";
import { decodePayment, reportedPayment } from "@/lib/payments/method";
import { formatDate, formatCurrency, clientName } from "@/lib/utils";

/** Rarely needed, so it does not compete with the other buttons. */
const QUIET =
  "min-h-[40px] rounded-lg px-2.5 text-[13px] font-medium text-[var(--txt2)] hover:bg-[var(--elevated)] hover:text-[#B91C1C]";

/** The customer says they paid; somebody has to confirm it. */
const toCheck = (inv) => inv.status === "pending" && reportedPayment(inv.notes) !== null;

/** Nobody owes money for a cancelled order, though its invoice stays pending. */
const isUnpaid = (inv) => inv.status === "pending" && inv.orders?.status !== "cancelled";

function statusTag(inv) {
  if (toCheck(inv)) return <Tag tone="blue">Check payment</Tag>;
  if (inv.status === "pending" && !isUnpaid(inv)) return <Tag>Order cancelled</Tag>;
  if (inv.status === "pending") return <Tag tone="amber">Unpaid</Tag>;
  if (inv.status === "paid") return <Tag tone="green">Paid</Tag>;
  if (inv.status === "failed") return <Tag tone="red">Failed</Tag>;
  return <Tag>{inv.status === "refunded" ? "Refunded" : inv.status}</Tag>;
}

/** Plans and extra credits have no order, so what was bought is in the notes. */
function serviceOf(inv) {
  if (inv.orders?.service_tiers?.label) return inv.orders.service_tiers.label;
  const notes = inv.notes || "";
  if (/subscription/i.test(notes)) {
    const name = notes.split("—")[0].replace("Subscription:", "").trim() || "Monthly";
    const plan = /\bplan\b/i.test(name) ? name : `${name} plan`;
    return plan[0].toUpperCase() + plan.slice(1);
  }
  if (/extra credits/i.test(notes)) {
    const m = notes.match(/Extra credits:\s*(\d+)\s*design/i);
    return m ? `${m[1]} extra credits` : "Extra credits";
  }
  return null;
}

/** Newest month first, by the day it was paid, or made when it is not paid. */
function byMonth(invoices) {
  const months = new Map();
  const day = (inv) => new Date(inv.paid_at ?? inv.created_at);
  for (const inv of [...invoices].sort((a, b) => day(b) - day(a))) {
    // UTC, so the server and the browser agree on the month.
    const label = day(inv).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    months.set(label, [...(months.get(label) ?? []), inv]);
  }
  return [...months].map(([label, list]) => ({
    label,
    list,
    paid: list.filter((i) => i.status === "paid").reduce((sum, i) => sum + Number(i.amount), 0),
  }));
}

export function AdminInvoicesUI({
  invoices,
  paypalAuto = false,
  initialFilter = "all",
  recordId,
}: {
  invoices: any[];
  paypalAuto?: boolean;
  initialFilter?: string;
  /** From ?record=, so "Check payment" opens the confirm box for that invoice. */
  recordId?: string;
}) {
  const router = useRouter();
  const [, startTx] = useTransition();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(
    ["all", "check", "pending", "paid", "refunded"].includes(initialFilter) ? initialFilter : "all"
  );
  const [loading, setLoading] = useState<string | null>(null);
  const [checkoutModal, setCheckoutModal] = useState<string | null>(null);
  const [checkoutUrlInput, setCheckoutUrlInput] = useState("");
  const [recording, setRecording] = useState<any>(
    () => invoices.find((i) => i.id === recordId && i.status === "pending") ?? null
  );
  const [refunding, setRefunding] = useState<any>(null);

  const filtered = invoices.filter((i) => {
    const q = search.toLowerCase();
    const mq =
      !q ||
      i.invoice_number?.toLowerCase().includes(q) ||
      i.orders?.order_number?.toLowerCase().includes(q) ||
      clientName(i.clients).toLowerCase().includes(q);
    const mf =
      filter === "all" ||
      (filter === "check" ? toCheck(i) : filter === "pending" ? isUnpaid(i) : i.status === filter);
    return mq && mf;
  });

  const stats = {
    paid: invoices.filter((i) => i.status === "paid"),
    pending: invoices.filter(isUnpaid),
  };
  const totalPaid = stats.paid.reduce((s, i) => s + Number(i.amount), 0);
  const totalPending = stats.pending.reduce((s, i) => s + Number(i.amount), 0);

  async function saveCheckoutLink(invoiceId: string) {
    if (!checkoutUrlInput.trim().startsWith("http")) {
      toast.error("Enter a valid URL");
      return;
    }
    setLoading(invoiceId);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkout_url: checkoutUrlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }
      toast.success("Payment link saved");
      setCheckoutModal(null);
      setCheckoutUrlInput("");
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(null);
    }
  }

  function downloadPDF(invoiceId: string) {
    const a = document.createElement("a");
    a.href = `/api/invoices/${invoiceId}/pdf`;
    a.download = `invoice-${invoiceId}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
  function copyLink(url: string) {
    navigator.clipboard.writeText(url);
    toast.success("Link copied!");
  }

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      {recording && (
        <RecordPayment
          invoice={recording}
          reported={reportedPayment(recording.notes)}
          onClose={() => setRecording(null)}
          onDone={() => {
            setRecording(null);
            startTx(() => router.refresh());
          }}
        />
      )}
      {refunding && (
        <MarkRefunded
          invoice={refunding}
          paypalAuto={paypalAuto}
          onClose={() => setRefunding(null)}
          onDone={() => {
            setRefunding(null);
            startTx(() => router.refresh());
          }}
        />
      )}
      {checkoutModal && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCheckoutLink(checkoutModal);
          }}
          className="mb-4 flex flex-col gap-2 rounded-xl border border-[var(--border2)] bg-[var(--surface)] p-4 sm:flex-row"
        >
          <input
            autoFocus
            type="url"
            required
            value={checkoutUrlInput}
            onChange={(e) => setCheckoutUrlInput(e.target.value)}
            aria-label="Payment link"
            placeholder={`Payment link for ${invoices.find((i) => i.id === checkoutModal)?.invoice_number ?? "this invoice"}`}
            className="input flex-1"
          />
          <button
            type="submit"
            disabled={!!loading}
            className="min-h-[44px] rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white"
          >
            Save link
          </button>
          <button
            type="button"
            onClick={() => setCheckoutModal(null)}
            className="min-h-[44px] rounded-lg border border-[var(--border2)] px-4 text-sm font-semibold"
          >
            Cancel
          </button>
        </form>
      )}

      <div className="mb-4 space-y-3">
        <p className="text-sm text-[var(--txt2)]">
          <strong className="num text-[var(--txt)]">{formatCurrency(totalPending)}</strong> to
          collect, <strong className="num text-[var(--txt)]">{formatCurrency(totalPaid)}</strong>{" "}
          collected
        </p>
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search invoice, order or client"
        />
        <FilterTabs
          label="Filter invoices"
          value={filter}
          onChange={setFilter}
          tabs={[
            { key: "all", label: "All", count: invoices.length },
            { key: "check", label: "To check", count: invoices.filter(toCheck).length },
            { key: "pending", label: "Unpaid", count: stats.pending.length },
            { key: "paid", label: "Paid", count: stats.paid.length },
            {
              key: "refunded",
              label: "Refunded",
              count: invoices.filter((i) => i.status === "refunded").length,
            },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyNote
          title={invoices.length === 0 ? "No invoices yet" : "No invoices match"}
          body={
            invoices.length === 0
              ? "An invoice is made for each order."
              : "Try another filter or a shorter search."
          }
        />
      ) : (
        <div className="space-y-5">
          {byMonth(filtered).map((month) => (
            <section key={month.label} aria-label={month.label}>
              <h2
                style={{ fontFamily: "Inter, sans-serif" }}
                className="mb-2 flex items-baseline justify-between gap-3 px-1 text-[13px] font-semibold text-[var(--txt2)]"
              >
                {month.label}
                {month.paid > 0 && (
                  <span className="num font-medium">{formatCurrency(month.paid)} paid</span>
                )}
              </h2>
              <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                {month.list.map((inv) => {
                  const paid = inv.status === "paid" ? decodePayment(inv.payoneer_ref) : null;
                  const pending = inv.status === "pending";
                  return (
                    <li
                      key={inv.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1fr)_auto_80px]"
                      style={{ opacity: loading === inv.id ? 0.6 : 1 }}
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-[15px] font-semibold text-[var(--txt)]">
                          <span className="truncate">{clientName(inv.clients)}</span>
                          {statusTag(inv)}
                        </p>
                        <p className="mt-0.5 break-words text-[13px] text-[var(--txt2)]">
                          {inv.orders?.order_number ? (
                            <Link
                              href={`/admin/orders/${inv.orders.id}`}
                              className="text-[var(--txt2)] underline decoration-[var(--border3)] underline-offset-2 hover:text-[#2563EB]"
                            >
                              {inv.orders.order_number}
                            </Link>
                          ) : (
                            inv.invoice_number
                          )}
                          {[
                            serviceOf(inv),
                            paid?.label,
                            formatDate(inv.paid_at ?? inv.created_at, {
                              month: "short",
                              day: "numeric",
                              timeZone: "UTC", // the same day as the month heading
                            }),
                          ]
                            .filter(Boolean)
                            .map((part) => `, ${part}`)
                            .join("")}
                          {paid?.reference && (
                            <span className="block">Reference {paid.reference}</span>
                          )}
                        </p>
                      </div>
                      <p className="num text-right text-base font-bold text-[var(--txt)] md:order-last">
                        {formatCurrency(Number(inv.amount))}
                      </p>
                      <div className="col-span-2 flex flex-wrap gap-2 md:col-span-1 md:justify-end">
                        {pending && (
                          <>
                            <button
                              type="button"
                              onClick={() => setRecording(inv)}
                              disabled={loading === inv.id}
                              className={BTN_PRIMARY}
                            >
                              Record payment
                            </button>
                            {inv.payoneer_checkout_url ? (
                              <button
                                type="button"
                                onClick={() => copyLink(inv.payoneer_checkout_url)}
                                className={BTN}
                              >
                                Copy pay link
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setCheckoutModal(inv.id);
                                  setCheckoutUrlInput("");
                                }}
                                className={BTN}
                              >
                                Add pay link
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadPDF(inv.id)}
                          aria-label={`Download ${inv.invoice_number} as PDF`}
                          className={BTN}
                        >
                          <Download size={14} aria-hidden="true" />
                          {pending && <span className="sm:hidden">PDF</span>}
                          <span className={pending ? "hidden sm:inline" : undefined}>
                            {inv.invoice_number}
                          </span>
                        </button>
                        {inv.status === "paid" && (
                          <button
                            type="button"
                            onClick={() => setRefunding(inv)}
                            aria-label={`Refund ${inv.invoice_number}`}
                            className={QUIET}
                          >
                            Refund
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

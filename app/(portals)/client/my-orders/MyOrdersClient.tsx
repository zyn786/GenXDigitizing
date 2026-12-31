// @ts-nocheck
"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Download, RefreshCw, Star, Plus } from "lucide-react";
import { StatusPill } from "@/components/portals/Dash";
import { BTN, BTN_PRIMARY, EmptyNote, FilterTabs, Tag } from "@/components/portals/ListTools";
import { ORDER_STEPS, orderProgress } from "@/lib/order-progress";
import { formatDate, formatCurrency, TURNAROUND_OPTIONS } from "@/lib/utils";
import { saveFile } from "@/components/file-preview";

const txt = "var(--txt)",
  txt2 = "var(--txt2)",
  txt3 = "var(--txt3)";

function StarRating({ value, onChange }: any) {
  const [hover, setHover] = useState(0);
  const LABELS = ["", "Poor", "Fair", "Good", "Great", "Excellent!"];
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-1" role="radiogroup" aria-label="Rate your order">
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChange(i)}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(0)}
            aria-label={`${i} star${i > 1 ? "s" : ""} — ${LABELS[i]}`}
            className="cursor-pointer select-none border-none bg-transparent p-0 text-[26px] leading-none transition-all sm:text-[28px]"
            style={{ color: (hover || value) >= i ? "#F59E0B" : "#D1D5DB" }}
          >
            ★
          </button>
        ))}
      </div>
      {(hover || value) > 0 && (
        <span className="text-[13px] font-semibold" style={{ color: "#F59E0B" }}>
          {LABELS[hover || value]}
        </span>
      )}
    </div>
  );
}

/**
 * Four customer-facing steps (shared with the dashboard). The old timeline
 * listed only five raw statuses, so orders in revision or approved showed
 * no progress at all.
 */
function StatusTimeline({ status }: any) {
  const p = orderProgress(status);
  if (p.step < 0) return null;
  const tint = status === "revision" ? "#7C3AED" : p.step === 3 ? "#16A34A" : "#2563EB";
  return (
    <div className="mt-3 grid grid-cols-4 gap-1" aria-label={`Progress: ${p.label}`}>
      {ORDER_STEPS.map((s, i) => (
        <div key={s} className="min-w-0">
          <div
            className="h-1 rounded-full"
            style={{ background: i <= p.step ? tint : "var(--border)" }}
          />
          <div
            className="mt-1 truncate text-[12px]"
            style={{ color: i === p.step ? tint : txt3, fontWeight: i === p.step ? 600 : 400 }}
          >
            {i === p.step ? p.label : s}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MyOrdersClient({ orders, userId, newMessages = [] }: any) {
  const router = useRouter();
  const supabase = createClient();
  const [, startTx] = useTransition();
  const [filter, setFilter] = useState("all");
  const [reviewing, setReviewing] = useState<any>(null);
  const [stars, setStars] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittingRev, setSubmittingRev] = useState(false);
  // Reviews sent in this visit, so the button hides before the refresh lands.
  // The server (orders.reviews) is the real record; this used to be copied
  // into localStorage, where it went stale and leaked between accounts.
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());

  const filtered = orders.filter((o: any) => {
    if (filter === "all") return true;
    if (filter === "active")
      return ["submitted", "assigned", "in_progress", "review", "approved"].includes(o.status);
    if (filter === "delivered") return o.status === "delivered";
    if (filter === "revision") return o.status === "revision";
    return true;
  });

  async function submitReview(orderId: string, clientId: string) {
    if (!stars) {
      toast.error("Select a star rating");
      return;
    }
    if (!clientId) {
      toast.error("Cannot submit review — client record missing");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from("reviews").insert({
        order_id: orderId,
        client_id: clientId,
        stars,
        text: reviewText.trim() || null,
        is_published: true,
      });
      if (error) {
        toast.error("Failed: " + error.message);
        return;
      }
      setReviewed((s) => new Set(s).add(orderId));
      setReviewing(null);
      setStars(0);
      setReviewText("");
      // Notify admin
      fetch("/api/review-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          orderNumber: orders.find((o: any) => o.id === orderId)?.order_number,
          stars,
          clientName: orders.find((o: any) => o.id === orderId)?.clients?.users?.full_name,
        }),
      }).catch(() => {});
      toast.success("Thanks for your review");
      startTx(() => router.refresh());
    } catch {
      toast.error("Failed to submit review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function requestRevision(orderId: string) {
    const order = orders.find((o: any) => o.id === orderId);
    if (!order) return;
    setReviewText(""); // Clear any previous review text
    setReviewing(orderId + "-rev");
  }

  async function submitRevision(orderId: string) {
    const order = orders.find((o: any) => o.id === orderId);
    if (!order || !reviewText.trim()) {
      toast.error("Describe what changes you need");
      return;
    }
    setSubmittingRev(true);
    try {
      const res = await fetch("/api/orders/revision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          orderNumber: order.order_number,
          clientName: order.clients?.users?.full_name || "Client",
          revisionNotes: reviewText.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to request revision");
        return;
      }
      toast.success("Revision requested — our team will be in touch");
      setReviewing(null);
      setReviewText("");
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    } finally {
      setSubmittingRev(false);
    }
  }

  const activeCount = orders.filter((o: any) =>
    ["submitted", "assigned", "in_progress", "review", "approved"].includes(o.status)
  ).length;
  const deliveredCount = orders.filter((o: any) => o.status === "delivered").length;
  const revisionCount = orders.filter((o: any) => o.status === "revision").length;

  const tabs = [
    { key: "all", label: "All", count: orders.length },
    { key: "active", label: "In progress", count: activeCount },
    { key: "revision", label: "Being changed", count: revisionCount },
    { key: "delivered", label: "Delivered", count: deliveredCount },
  ];

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 max-w-full">
          <FilterTabs tabs={tabs} value={filter} onChange={setFilter} label="Filter orders" />
        </div>
        {orders.length > 0 && (
          <Link href="/client/new-order" className={BTN_PRIMARY}>
            <Plus size={15} aria-hidden="true" /> New order
          </Link>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyNote
          title={orders.length === 0 ? "No orders yet" : "Nothing here"}
          body={
            orders.length === 0
              ? "Upload your artwork and we'll turn it into a stitch-ready file."
              : "Try another tab to see the rest of your orders."
          }
        >
          {orders.length === 0 && (
            <Link href="/client/new-order" className={BTN_PRIMARY}>
              <Plus size={15} aria-hidden="true" /> Place your first order
            </Link>
          )}
        </EmptyNote>
      ) : (
        filtered.map((o: any) => {
          const t = TURNAROUND_OPTIONS[o.turnaround] ?? TURNAROUND_OPTIONS.standard;
          const outputFiles = (o.order_files ?? []).filter((f: any) => f.file_type === "output");
          const hasReview = o.reviews?.length > 0 || reviewed.has(o.id);
          const canReview = o.status === "delivered" && !hasReview;
          const isReviewing = reviewing === o.id;
          const invoice = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;

          return (
            <div
              key={o.id}
              onClick={() => router.push(`/client/my-orders/${o.id}`)}
              role="button"
              tabIndex={0}
              aria-label={`Open order ${o.order_number}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  router.push(`/client/my-orders/${o.id}`);
                }
              }}
              className="mb-2.5 cursor-pointer rounded-xl border p-3.5 transition-all active:scale-[0.99] sm:p-5"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-[var(--txt)]">
                    {o.design_name || o.service_tiers?.label || o.order_number}
                    <StatusPill status={o.status} />
                    {(o.turnaround === "rush" || o.turnaround === "urgent") && (
                      <Tag tone="amber">{t.label}</Tag>
                    )}
                    {newMessages.includes(o.id) && <Tag tone="red">New message</Tag>}
                  </p>
                  <p className="mt-1 text-[13px] text-[var(--txt2)]">
                    {[
                      o.order_number,
                      formatDate(o.created_at),
                      o.output_format,
                      hasReview && "Reviewed",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span className="num flex-shrink-0 text-lg font-bold text-[var(--txt)]">
                  {formatCurrency(Number(o.price || 0))}
                </span>
              </div>

              {/* Timeline — compact */}
              <StatusTimeline status={o.status} />

              {/* Actions */}
              {o.status === "delivered" && invoice?.status === "paid" && (
                <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                  {outputFiles.length > 0 ? (
                    outputFiles.map((f: any) => (
                      <button
                        key={f.id}
                        onClick={() => saveFile(f.signed_url || f.file_url, f.file_name)}
                        className={BTN}
                      >
                        <Download size={12} /> {f.format ?? f.file_name}
                      </button>
                    ))
                  ) : (
                    <span className="self-center text-xs" style={{ color: txt3 }}>
                      Files being prepared…
                    </span>
                  )}
                  <button onClick={() => requestRevision(o.id)} className={BTN}>
                    <RefreshCw size={14} aria-hidden="true" /> Ask for a change, free
                  </button>
                  {reviewing === o.id + "-rev" && (
                    <div
                      className="mt-2 flex w-full flex-col gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <textarea
                        value={reviewText}
                        onChange={(e) => setReviewText(e.target.value)}
                        rows={2}
                        placeholder="Describe what changes you need…"
                        aria-label="Revision request"
                        className="box-border w-full resize-none rounded-xl border p-2.5 text-xs outline-none"
                        style={{
                          background: "var(--elevated)",
                          borderColor: "var(--border2)",
                          color: txt,
                          fontFamily: "Inter,sans-serif",
                        }}
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setReviewing(null);
                            setReviewText("");
                          }}
                          className="flex-1 cursor-pointer rounded-lg border py-1.5 text-[12px] font-medium"
                          style={{
                            background: "var(--elevated)",
                            color: txt2,
                            borderColor: "var(--border2)",
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => submitRevision(o.id)}
                          disabled={submittingRev}
                          className="flex-1 cursor-pointer rounded-lg border-none py-1.5 text-[12px] font-semibold text-white"
                          style={{
                            background: "#2563EB",
                          }}
                        >
                          {submittingRev ? "Sending…" : "Submit"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Pay button */}
              {invoice?.status === "pending" && o.status !== "cancelled" && (
                <div
                  className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <a
                    href={`/client/invoices?pay=${invoice.id}`}
                    className="inline-flex cursor-pointer items-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white no-underline"
                    style={{ background: "#2563EB" }}
                  >
                    Pay {formatCurrency(Number(invoice.amount))}
                  </a>
                  {o.status === "delivered" && (
                    <span className="text-[12px]" style={{ color: txt3 }}>
                      Your files unlock as soon as payment clears.
                    </span>
                  )}
                </div>
              )}

              {/* Review: open to every delivered order, paid or not (as on the order page). */}
              {canReview && !isReviewing && (
                <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => setReviewing(o.id)} className={BTN}>
                    <Star size={13} /> Leave a review
                  </button>
                </div>
              )}

              {/* Review form */}
              {isReviewing && (
                <div
                  className="mt-4 pt-4"
                  style={{ borderTop: "1px solid var(--border)" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="mb-3 text-[13px] font-semibold sm:text-sm" style={{ color: txt }}>
                    How was your experience?
                  </p>
                  <div className="mb-3">
                    <StarRating value={stars} onChange={setStars} />
                  </div>
                  <textarea
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    rows={3}
                    placeholder="Stitch quality, turnaround, communication…"
                    aria-label="Review text"
                    className="mb-3 box-border w-full resize-none rounded-xl border p-3 text-[13px] outline-none sm:text-sm"
                    style={{
                      background: "var(--elevated)",
                      borderColor: "var(--border2)",
                      color: txt,
                      fontFamily: "Inter,sans-serif",
                    }}
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setReviewing(null);
                        setStars(0);
                        setReviewText("");
                      }}
                      className="flex-1 cursor-pointer rounded-xl border py-2.5 text-[13px] font-medium"
                      style={{
                        background: "var(--elevated)",
                        color: txt2,
                        borderColor: "var(--border2)",
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => submitReview(o.id, o.client_id)}
                      disabled={!stars || submitting}
                      className="flex-[2] cursor-pointer rounded-xl border-none py-2.5 text-[13px] font-semibold text-white"
                      style={{
                        background: !stars ? "var(--border2)" : "#2563EB",
                        cursor: !stars ? "not-allowed" : "pointer",
                      }}
                    >
                      {submitting ? "Submitting…" : "Send review"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

// @ts-nocheck
"use client";

import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Check } from "lucide-react";
import { Panel } from "@/components/portals/Dash";
import { Field, INPUT, TEXTAREA } from "@/components/portals/FormParts";
import { BTN, BTN_PRIMARY, BTN_QUIET, Tag } from "@/components/portals/ListTools";
import { PLAN_CONFIG } from "@/lib/plans";
import { CREDIT_PACKS } from "@/lib/credit-packs";
import { planHistory } from "@/lib/plan-history";
import { requestedPlan } from "@/lib/subscriptions";
import { renewalPlan } from "@/lib/plan-renewal";
import { reportedPayment } from "@/lib/payments/method";
import { CANCELLATION_REASONS, type CancellationReason } from "@/types";

const PLANS = Object.entries(PLAN_CONFIG).map(([id, config]) => ({ id, ...config }));
const planName = (id: string) => `${PLAN_CONFIG[id]?.label ?? id} plan`;

export function SubscribePlans({
  profile,
  subscription,
  waiting,
  history: subHistory,
  invoices,
  orderCount,
  prices,
}: any) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [supabase] = useState(createClient);
  const [currentSub, setCurrentSub] = useState(subscription);
  const [buying, setBuying] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState<CancellationReason | "">("");
  const [cancelNotes, setCancelNotes] = useState("");
  const [showPlans, setShowPlans] = useState(false);
  const preselectedPlan = searchParams.get("plan");
  useEffect(() => setCurrentSub(subscription), [subscription]);

  // A payment we confirm, or an answer to a cancellation, shows by itself.
  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase
      .channel(`client-sub-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "client_subscriptions",
          filter: `client_id=eq.${profile.id}`,
        },
        () => router.refresh()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  // Scroll to the plan picked on the public page
  useEffect(() => {
    if (!preselectedPlan) return;
    document
      .getElementById(`plan-card-${preselectedPlan}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [preselectedPlan]);
  async function requestPlan(planId) {
    if (!profile?.id) {
      toast.error("Profile not loaded");
      return;
    }
    setBuying(planId);
    try {
      const res = await fetch("/api/subscriptions/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planId, clientId: profile.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not start the plan. Please try again.");
        return;
      }
      router.push(data.invoiceId ? `/client/invoices?pay=${data.invoiceId}` : "/client/invoices");
    } catch {
      toast.error("Network error");
    } finally {
      setBuying(null);
    }
  }

  async function buyCredits(pack) {
    if (!profile?.id || buying) return;
    setBuying(`credits-${pack.count}`);
    try {
      const res = await fetch("/api/subscriptions/extra-credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: profile.id, credits: pack.count, amount: pack.price }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not add the credits. Please try again.");
        return;
      }
      router.push(data.invoiceId ? `/client/invoices?pay=${data.invoiceId}` : "/client/invoices");
    } catch {
      toast.error("Network error");
    } finally {
      setBuying(null);
    }
  }

  async function cancelPlan(reason?: string, notes?: string) {
    if (!profile?.id) {
      toast.error("Profile not loaded");
      return;
    }
    // Optimistic: update local state immediately
    setCurrentSub((prev: any) =>
      prev
        ? {
            ...prev,
            status: "cancellation_requested",
            cancellation_reason: reason,
            cancellation_notes: notes,
          }
        : null
    );
    setCancelling(false);
    setCancelReason("");
    setCancelNotes("");
    toast.success("Cancellation requested. Our team will review and confirm.");

    try {
      const res = await fetch("/api/subscriptions/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, notes }),
      });
      if (!res.ok) {
        // Revert on failure
        setCurrentSub((prev: any) =>
          prev
            ? { ...prev, status: "active", cancellation_reason: null, cancellation_notes: null }
            : null
        );
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Failed to cancel");
      }
    } catch {
      setCurrentSub((prev: any) =>
        prev
          ? { ...prev, status: "active", cancellation_reason: null, cancellation_notes: null }
          : null
      );
      toast.error("Network error");
    }
  }

  async function withdrawRequest() {
    if (!currentSub?.id) {
      toast.error("No active request");
      return;
    }
    // Optimistic: revert to active instantly
    setCurrentSub((prev: any) =>
      prev
        ? { ...prev, status: "active", cancellation_reason: null, cancellation_notes: null }
        : null
    );
    toast.success("Request withdrawn. Plan is active.");

    try {
      const res = await fetch("/api/subscriptions/cancel-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subId: currentSub.id, action: "deny" }),
      });
      if (!res.ok) {
        // Revert on failure
        setCurrentSub((prev: any) => (prev ? { ...prev, status: "cancellation_requested" } : null));
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Failed to withdraw");
      }
    } catch {
      setCurrentSub((prev: any) => (prev ? { ...prev, status: "cancellation_requested" } : null));
      toast.error("Network error");
    }
  }

  const status = currentSub?.status;
  const active = status === "active";
  const price = (plan: string) => (prices[plan] ? formatCurrency(prices[plan]) : "—");
  const extra = profile?.credit_balance || 0;
  const rolled = currentSub?.designs_rolled_over || 0;
  const used = currentSub?.designs_used || 0;
  const total = (currentSub?.designs_total || 0) + rolled + extra;
  const planCredits = Math.max(0, total - extra - used);
  // The invoice for this request, not one from an earlier plan.
  const invoice =
    waiting &&
    invoices.find(
      (i: any) =>
        requestedPlan(i.notes) === waiting.plan &&
        ["pending", "paid"].includes(i.status) &&
        new Date(i.created_at).getTime() > new Date(waiting.created_at).getTime() - 300_000
    );
  // The invoice for the next month of the plan in use.
  const nextMonth =
    currentSub &&
    invoices.find((i: any) => i.status === "pending" && renewalPlan(i.notes) === currentSub.plan);
  const nextReported = nextMonth && reportedPayment(nextMonth.notes) !== null;
  const history = planHistory(subHistory, invoices);
  const hasPlan = Boolean(currentSub || waiting);
  const plansOpen = !hasPlan || showPlans;

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-[1000px] space-y-5">
        {currentSub && (
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-syne text-lg font-bold leading-snug text-[var(--txt)]">
                  {planName(currentSub.plan)}
                </h2>
                <p className="mt-0.5 text-sm text-[var(--txt2)]">
                  {price(currentSub.plan)} a month, {currentSub.designs_total} designs
                </p>
              </div>
              {active ? (
                <Tag tone="green">Active</Tag>
              ) : (
                <Tag tone="amber">{status === "paused" ? "Paused" : "Cancellation requested"}</Tag>
              )}
            </div>

            {active && (
              <>
                <p className="mt-5 text-sm text-[var(--txt2)]">
                  <strong className="num text-3xl font-bold text-[var(--txt)]">
                    {planCredits + extra}
                  </strong>{" "}
                  of {total} credits left
                </p>
                <div
                  aria-hidden="true"
                  className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--border)]"
                >
                  <div
                    className="h-full rounded-full bg-[#2563EB]"
                    style={{
                      width: `${total > 0 ? Math.min(100, ((planCredits + extra) / total) * 100) : 0}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-[13px] text-[var(--txt2)]">
                  {[
                    currentSub.current_period_end &&
                      `${nextMonth ? "Month ends" : "Renews"} ${formatDate(currentSub.current_period_end)}`,
                    `${orderCount} ${orderCount === 1 ? "order" : "orders"} this period`,
                    rolled > 0 && `${rolled} carried over from last month`,
                    extra > 0 && `${extra} extra`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {!cancelling && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link href="/client/new-order" className={BTN_PRIMARY}>
                      New order
                    </Link>
                    <a href="#extra-credits" className={cn(BTN, "hidden sm:inline-flex")}>
                      Get more credits
                    </a>
                    <button
                      type="button"
                      onClick={() => setCancelling(true)}
                      className={cn(BTN_QUIET, "ml-auto")}
                    >
                      Cancel plan
                    </button>
                  </div>
                )}
              </>
            )}

            {(status === "paused" || (active && nextMonth && !cancelling)) && (
              <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-[var(--txt2)]">
                  {!nextMonth
                    ? "Your plan is paused. Message us to start it again."
                    : nextReported
                      ? "Thank you. We are checking your payment for the next month."
                      : status === "paused"
                        ? "The next month is not paid yet. Pay it to start your plan again."
                        : `Your next ${currentSub.designs_total} designs are added when the next month is paid.`}
                </p>
                {nextMonth && !nextReported && (
                  <Link href={`/client/invoices?pay=${nextMonth.id}`} className={BTN_PRIMARY}>
                    Pay {formatCurrency(Number(nextMonth.amount))}
                  </Link>
                )}
              </div>
            )}

            {status === "cancellation_requested" && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-[var(--txt2)]">
                  We are looking at your request. Plan credits are on hold until then. Keep your
                  plan to use them.
                </p>
                <button type="button" onClick={withdrawRequest} className={BTN}>
                  Keep my plan
                </button>
              </div>
            )}

            {active && cancelling && (
              <form
                className="mt-5 space-y-4 border-t border-[var(--border)] pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  cancelPlan(cancelReason || undefined, cancelNotes || undefined);
                }}
              >
                <p className="text-sm text-[var(--txt2)]">
                  We check each request first. Plan credits are on hold while we do.
                  {extra > 0 &&
                    ` Your ${extra} extra ${extra === 1 ? "credit is" : "credits are"} removed when the plan ends.`}
                </p>
                <Field label="Why are you cancelling?">
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value as CancellationReason)}
                    className={INPUT}
                  >
                    <option value="">Choose a reason (optional)</option>
                    {CANCELLATION_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Anything we should know? (optional)">
                  <textarea
                    value={cancelNotes}
                    onChange={(e) => setCancelNotes(e.target.value)}
                    rows={2}
                    className={TEXTAREA}
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setCancelling(false)} className={BTN}>
                    Keep my plan
                  </button>
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] items-center rounded-lg bg-[#B91C1C] px-3.5 text-[13px] font-semibold text-white hover:bg-[#991B1B]"
                  >
                    Ask to cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {waiting && (
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-syne text-lg font-bold leading-snug text-[var(--txt)]">
                  {currentSub ? `Next: ${planName(waiting.plan)}` : planName(waiting.plan)}
                </h2>
                <p className="mt-0.5 text-sm text-[var(--txt2)]">
                  {price(waiting.plan)} a month, {waiting.designs_total} designs
                </p>
              </div>
              <Tag tone="amber">
                {invoice?.status === "pending" ? "Waiting for payment" : "Starting soon"}
              </Tag>
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[var(--txt2)]">
                {!invoice
                  ? "We are preparing your invoice. You will get a message when it is ready."
                  : invoice.status === "paid"
                    ? "Payment received, thank you. We are switching your plan on."
                    : active
                      ? `Starts once we confirm your payment. Until then your ${planName(currentSub.plan)} keeps running.`
                      : "Pay the invoice and your plan starts once we confirm the payment."}
              </p>
              {invoice?.status === "pending" && (
                <Link href={`/client/invoices?pay=${invoice.id}`} className={BTN_PRIMARY}>
                  Pay {formatCurrency(Number(invoice.amount))}
                </Link>
              )}
            </div>
          </section>
        )}

        <section aria-labelledby="plans-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="plans-heading" className="font-syne text-lg font-bold text-[var(--txt)]">
              {hasPlan ? "Other plans" : "Choose a plan"}
            </h2>
            {hasPlan && (
              <button
                type="button"
                aria-expanded={showPlans}
                onClick={() => setShowPlans(!showPlans)}
                className={BTN}
              >
                {showPlans ? "Hide plans" : "Compare plans"}
              </button>
            )}
          </div>
          {!hasPlan && (
            <p className="-mt-1 mb-4 text-sm text-[var(--txt2)]">
              One price a month, faster turnaround and priority support.
            </p>
          )}
          {plansOpen && currentSub && status !== "paused" && (
            <p className="mb-4 text-sm text-[var(--txt2)]">
              Your {planName(currentSub.plan)} keeps running until the new plan is paid. Then the
              new one takes over
              {planCredits > 0
                ? ", and plan credits you have not used are lost. Extra credits stay."
                : "."}
            </p>
          )}
          {plansOpen && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              {PLANS.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  price={price(plan.id)}
                  each={prices[plan.id] ? formatCurrency(prices[plan.id] / plan.designs) : null}
                  picked={preselectedPlan === plan.id}
                  current={currentSub?.plan === plan.id}
                  waiting={waiting?.plan === plan.id}
                  switching={!!currentSub}
                  busy={buying === plan.id}
                  disabled={!!buying}
                  onPick={() => requestPlan(plan.id)}
                />
              ))}
            </div>
          )}
        </section>

        {active && (
          <Panel title="Extra credits" className="scroll-mt-4">
            <div id="extra-credits" className="px-4 pb-4 sm:px-5 sm:pb-5">
              <p className="text-sm text-[var(--txt2)]">
                Bought once and yours while you have a plan. A standard design uses 1 credit. Larger
                ones use more, shown when you order.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
                {CREDIT_PACKS.map((pack) => (
                  <button
                    key={pack.count}
                    type="button"
                    disabled={!!buying}
                    onClick={() => buyCredits(pack)}
                    className="flex min-h-[60px] items-center justify-between gap-3 rounded-lg border border-[var(--border2)] px-4 py-3 text-left transition-colors hover:border-[#2563EB] disabled:opacity-60"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-[var(--txt)]">
                        {pack.count} credits
                      </span>
                      <span className="block text-[13px] text-[var(--txt2)]">
                        {formatCurrency(pack.price / pack.count)} each
                      </span>
                    </span>
                    <span className="num text-lg font-bold text-[#2563EB]">
                      {buying === `credits-${pack.count}`
                        ? "Adding…"
                        : `Buy, ${formatCurrency(pack.price)}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </Panel>
        )}

        {history.length > 0 && (
          <Panel title="History" link={{ label: "All invoices", href: "/client/invoices" }}>
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {history.map((entry) => (
                <li key={entry.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--txt)]">{entry.title}</p>
                    <p className="mt-0.5 text-[13px] text-[var(--txt2)]">{entry.detail}</p>
                  </div>
                  <Tag tone={entry.tone}>{entry.state}</Tag>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}

function PlanCard({
  plan,
  price,
  each,
  picked,
  current,
  waiting,
  switching,
  busy,
  disabled,
  onPick,
}: any) {
  const [open, setOpen] = useState(false);
  const popular = plan.id === "business";
  return (
    <article
      id={`plan-card-${plan.id}`}
      className={cn(
        "flex flex-col rounded-xl border bg-[var(--surface)] p-4 sm:p-5",
        picked || popular ? "border-[#2563EB]" : "border-[var(--border)]",
        picked && "ring-2 ring-[#2563EB]/25"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-syne text-base font-bold text-[var(--txt)]">{plan.label}</h3>
        {current ? (
          <Tag tone="green">Your plan</Tag>
        ) : waiting ? (
          <Tag tone="amber">Waiting</Tag>
        ) : (
          popular && <Tag tone="blue">Most popular</Tag>
        )}
      </div>
      <p className="mt-2 text-sm text-[var(--txt2)]">
        <strong className="num text-[28px] font-bold leading-none text-[var(--txt)]">
          {price}
        </strong>{" "}
        a month
      </p>
      <p className="mt-1.5 text-sm text-[var(--txt2)]">
        {plan.designs} designs{each && `, ${each} each`}
      </p>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="mt-1 self-start text-[13px] font-semibold text-[#2563EB] md:hidden"
      >
        {open ? "Show less" : "What you get"}
      </button>
      <ul
        className={cn(
          "mt-1 flex-1 space-y-1.5 text-[13px] text-[var(--txt2)] md:mt-4 md:block",
          !open && "hidden"
        )}
      >
        {plan.features.map((f: string) => (
          <li key={f} className="flex items-start gap-2">
            <Check size={14} aria-hidden="true" className="mt-0.5 flex-shrink-0 text-[#15803D]" />
            {f}
          </li>
        ))}
      </ul>
      {!current && !waiting && (
        <button
          type="button"
          disabled={disabled}
          onClick={onPick}
          className={cn(BTN_PRIMARY, "mt-4 min-h-[44px] w-full")}
        >
          {busy ? "Starting…" : `${switching ? "Switch to" : "Choose"} ${plan.label}`}
        </button>
      )}
    </article>
  );
}

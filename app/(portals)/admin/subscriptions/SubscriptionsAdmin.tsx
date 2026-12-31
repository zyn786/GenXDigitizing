// @ts-nocheck
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Panel } from "@/components/portals/Dash";
import {
  BTN,
  BTN_PRIMARY,
  BTN_QUIET,
  ConfirmButton,
  EmptyNote,
  Tag,
} from "@/components/portals/ListTools";
import { logAuditEvent } from "@/lib/audit-log";
import { linkForAmount, paypalUrl } from "@/lib/payments/link";
import { PLAN_CONFIG } from "@/lib/plans";
import { endOtherPlans, requestedPlan } from "@/lib/subscriptions";
import { dropRenewalBills, renewalPlan } from "@/lib/plan-renewal";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";

const PLANS = ["starter", "business", "pro", "pro_max"] as const;
const planLabel = (plan: string) => PLAN_CONFIG[plan]?.label ?? plan;

const REASON: Record<string, string> = {
  too_expensive: "Too expensive",
  not_enough_designs: "Not enough designs",
  found_alternative: "Found another service",
  not_using_enough: "Not using it enough",
  poor_quality: "Quality",
  cancelled_by_admin: "Cancelled by you",
  rejected_by_admin: "Rejected by you",
  plan_change: "Changed plan",
  request_replaced: "Chose another plan before paying",
  refunded: "Refunded",
  other: "Other",
};

const post = (url: string, body: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);

interface Props {
  subscriptions: any[];
  invoices: any[];
  planPrices: Record<string, number>;
  /** The PayPal link customers pay on now. */
  payLink: string | null;
  clientEmails: string[];
}

export function SubscriptionsAdmin({
  subscriptions,
  invoices,
  planPrices,
  payLink,
  clientEmails,
}: Props) {
  const supabase = createClient();
  const router = useRouter();
  const [, startTx] = useTransition();
  const [subs, setSubs] = useState(subscriptions);
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => startTx(() => router.refresh());

  useEffect(() => setSubs(subscriptions), [subscriptions]);

  // A change made by a customer, or in another window, shows by itself.
  useEffect(() => {
    const db = createClient();
    const channel = db
      .channel("admin-subs")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "client_subscriptions" },
        refresh
      )
      .subscribe();
    return () => {
      db.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clientIdOf = (sub) => sub.clients?.id || sub.client_id;
  const emailOf = (sub) => sub.clients?.user?.email || "";
  const priceOf = (sub) => planPrices[sub.plan] ?? PLAN_CONFIG[sub.plan]?.price ?? 0;
  const setStatus = (id: string, status: string) =>
    setSubs((list) => list.map((s) => (s.id === id ? { ...s, status } : s)));

  /** The newest invoice for the plan a customer asked for, not a renewal. */
  const invoiceOf = (sub) =>
    invoices.find((i) => i.client_id === clientIdOf(sub) && requestedPlan(i.notes) === sub.plan);

  /** Runs one action at a time and reports a failure in plain words. */
  async function run(id: string, failed: string, action: () => Promise<void>) {
    setBusy(id);
    try {
      await action();
    } catch (err) {
      console.error("[subscriptions]", err);
      toast.error(failed);
    } finally {
      setBusy(null);
    }
  }

  async function notify(sub, notice: Record<string, unknown>) {
    const { data } = await supabase
      .from("clients")
      .select("user_id")
      .eq("id", clientIdOf(sub))
      .single();
    if (data?.user_id) await post("/api/notifications", { userId: data.user_id, ...notice });
  }

  const planMail = (sub) => ({
    email: emailOf(sub),
    planLabel: planLabel(sub.plan),
    price: priceOf(sub),
    designs: sub.designs_total,
  });

  const sendPaymentLink = (sub) =>
    run(sub.id, "Could not send the payment link.", async () => {
      const link = linkForAmount(payLink, priceOf(sub), "USD");
      const mail = await post("/api/admin/subscriptions/email", {
        kind: "payment_link",
        ...planMail(sub),
        link,
      });
      if (!mail?.ok) throw new Error("payment link email failed");
      await notify(sub, {
        type: "payment",
        title: `Your ${planLabel(sub.plan)} plan is ready to pay`,
        body: `Pay $${priceOf(sub)} with PayPal on your Invoices page to start your plan.`,
        action_url: "/client/invoices",
      });
      logAuditEvent({
        action: "subscription_payment_link_sent",
        entity: "subscription",
        entityId: sub.id,
        newData: { payment_link: link },
      });
      toast.success("Payment link sent");
    });

  const activate = (sub) =>
    run(sub.id, "Could not start the plan.", async () => {
      // The next month of the old plan is no longer owed. First, because the step
      // below marks the customer's newest plan invoice as paid.
      await dropRenewalBills(supabase, clientIdOf(sub));
      // One transaction: starts the plan, marks its invoice paid, moves the client group.
      const { data: result, error } = await supabase.rpc("approve_subscription", {
        p_sub_id: sub.id,
        p_client_id: clientIdOf(sub),
        p_payment_link: null,
      });
      if (error || !result?.success) {
        toast.error(result?.error || error?.message || "Could not start the plan.");
        return;
      }
      setStatus(sub.id, "active");
      await endOtherPlans(supabase, clientIdOf(sub), sub.id).catch((e) => {
        console.error("[subscriptions] old plan:", e);
        toast.error("The new plan started, but the old one is still running. Please cancel it.");
      });
      logAuditEvent({
        action: "subscription_approved",
        entity: "subscription",
        entityId: sub.id,
        newData: { plan: sub.plan, clientId: clientIdOf(sub) },
      });
      const invoice = invoiceOf(sub);
      const [mail] = await Promise.all([
        emailOf(sub)
          ? post("/api/admin/subscriptions/email", {
              kind: "approved",
              ...planMail(sub),
              features: PLAN_CONFIG[sub.plan]?.features,
              invoiceNumber: invoice?.invoice_number || "N/A",
            })
          : null,
        notify(sub, {
          type: "system",
          title: "Your plan is active",
          body: `Your ${planLabel(sub.plan)} plan has started: ${sub.designs_total} designs a month. You can order now.`,
          action_url: "/client/new-order",
        }),
        invoice?.id ? fetch(`/api/invoices/${invoice.id}/pdf`).catch(() => null) : null,
      ]);
      if (mail?.ok) toast.success("Plan started. The customer has an email.");
      else toast.warning("Plan started, but the email to the customer was not sent.");
      refresh();
    });

  const setPaused = (sub, paused: boolean) =>
    run(sub.id, "Could not change the plan.", async () => {
      const status = paused ? "paused" : "active";
      const { error } = await supabase
        .from("client_subscriptions")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", sub.id);
      if (error) throw error;
      setStatus(sub.id, status);
      logAuditEvent({
        action: paused ? "subscription_paused" : "subscription_resumed",
        entity: "subscription",
        entityId: sub.id,
      });
      toast.success(paused ? "Plan paused" : "Plan running again");
    });

  const end = (sub, reason: "cancelled_by_admin" | "rejected_by_admin") =>
    run(sub.id, "Could not end the plan.", async () => {
      const res = await post("/api/subscriptions/cancel", {
        clientId: clientIdOf(sub),
        clientEmail: emailOf(sub),
        subId: sub.id,
        reason,
      });
      if (!res?.ok) throw new Error("cancel failed");
      const rejected = reason === "rejected_by_admin";
      const invoice = rejected ? invoiceOf(sub) : null;
      if (invoice?.status === "pending") {
        const { error } = await supabase
          .from("invoices")
          .update({ status: "cancelled" })
          .eq("id", invoice.id);
        if (error) toast.error(`Invoice ${invoice.invoice_number} is still open.`);
      }
      setStatus(sub.id, "cancelled");
      logAuditEvent({
        action: rejected ? "subscription_rejected" : "subscription_cancelled",
        entity: "subscription",
        entityId: sub.id,
        newData: { by: "admin", clientId: clientIdOf(sub) },
      });
      toast.success(rejected ? "Request rejected" : "Plan cancelled");
      refresh();
    });

  const answerCancellation = (sub, approve: boolean) =>
    run(sub.id, "Could not save your answer.", async () => {
      const res = await post("/api/subscriptions/cancel-review", {
        subId: sub.id,
        action: approve ? "approve" : "deny",
      });
      if (!res?.ok) throw new Error("cancel review failed");
      setStatus(sub.id, approve ? "cancelled" : "active");
      logAuditEvent({
        action: approve ? "cancellation_approved" : "cancellation_denied",
        entity: "subscription",
        entityId: sub.id,
      });
      toast.success(approve ? "Plan cancelled" : "Plan kept");
      refresh();
    });

  const by = (status: string) => subs.filter((s) => s.status === status);
  const pending = by("pending");
  const leaving = by("cancellation_requested");
  const running = [...by("active"), ...by("paused")];
  const ended = by("cancelled");
  const unpaidRenewal = (sub) =>
    invoices.some(
      (i) =>
        i.status === "pending" &&
        i.client_id === clientIdOf(sub) &&
        renewalPlan(i.notes) === sub.plan
    );
  const replaces = (sub) => [...running, ...leaving].find((s) => clientIdOf(s) === clientIdOf(sub));
  const row = (sub) => ({ sub, price: priceOf(sub), dim: busy === sub.id });

  return (
    <div className="portal-content space-y-5" style={{ background: "var(--bg)" }}>
      {pending.length > 0 && (
        <Panel title={`Waiting for payment (${pending.length})`}>
          <ul>
            {pending.map((sub) => (
              <SubRow
                key={sub.id}
                {...row(sub)}
                detail={[
                  `asked ${formatDate(sub.created_at)}`,
                  replaces(sub) && `replaces ${planLabel(replaces(sub).plan)} once paid`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              >
                {payLink && emailOf(sub) && (
                  <button
                    type="button"
                    disabled={busy === sub.id}
                    onClick={() => sendPaymentLink(sub)}
                    className={BTN}
                  >
                    Send PayPal link
                  </button>
                )}
                <ConfirmButton
                  label="Paid, start plan"
                  ask="Yes, payment arrived"
                  disabled={busy === sub.id}
                  onConfirm={() => activate(sub)}
                  className={BTN_PRIMARY}
                  confirmClassName={BTN_PRIMARY}
                />
                <ConfirmButton
                  label="Reject"
                  ask="Yes, reject"
                  disabled={busy === sub.id}
                  onConfirm={() => end(sub, "rejected_by_admin")}
                />
              </SubRow>
            ))}
          </ul>
        </Panel>
      )}

      {leaving.length > 0 && (
        <Panel title={`Asked to cancel (${leaving.length})`}>
          <ul>
            {leaving.map((sub) => (
              <SubRow
                key={sub.id}
                {...row(sub)}
                detail={[
                  sub.cancellation_reason &&
                    (REASON[sub.cancellation_reason] ?? sub.cancellation_reason),
                  sub.cancellation_notes && `"${sub.cancellation_notes}"`,
                  `asked ${formatDate(sub.updated_at || sub.created_at)}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              >
                <button
                  type="button"
                  disabled={busy === sub.id}
                  onClick={() => answerCancellation(sub, false)}
                  className={BTN}
                >
                  Keep plan
                </button>
                <ConfirmButton
                  label="Cancel plan"
                  ask="Yes, cancel"
                  disabled={busy === sub.id}
                  onConfirm={() => answerCancellation(sub, true)}
                />
              </SubRow>
            ))}
          </ul>
        </Panel>
      )}

      {running.length === 0 ? (
        pending.length + leaving.length === 0 && (
          <EmptyNote
            title="No plans running"
            body="A plan a customer asks for appears here. You can also add one below."
          />
        )
      ) : (
        <Panel title={`Running plans (${running.length})`}>
          <ul>
            {running.map((sub) => {
              const paused = sub.status === "paused";
              return (
                <SubRow
                  key={sub.id}
                  {...row(sub)}
                  tag={paused && <Tag tone="amber">Paused</Tag>}
                  detail={[
                    `${sub.designs_used ?? 0} of ${sub.designs_total} designs used`,
                    sub.designs_rolled_over > 0 && `${sub.designs_rolled_over} carried over`,
                    unpaidRenewal(sub)
                      ? `next month not paid, due ${formatDate(sub.current_period_end)}`
                      : sub.current_period_end && `renews ${formatDate(sub.current_period_end)}`,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                >
                  <button
                    type="button"
                    disabled={busy === sub.id}
                    onClick={() => setPaused(sub, !paused)}
                    className={BTN}
                  >
                    {paused ? "Resume" : "Pause"}
                  </button>
                  <ConfirmButton
                    label="Cancel plan"
                    ask="Yes, cancel"
                    disabled={busy === sub.id}
                    onConfirm={() => end(sub, "cancelled_by_admin")}
                  />
                </SubRow>
              );
            })}
          </ul>
        </Panel>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <PayPalLink link={payLink} onSaved={refresh} />
        <AddPlan prices={planPrices} emails={clientEmails} onCreated={refresh} />
      </div>
      <PlanPrices prices={planPrices} onSaved={refresh} />

      {ended.length > 0 && (
        <details className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <summary className="flex min-h-[48px] cursor-pointer items-center px-4 text-sm font-semibold text-[var(--txt)] sm:px-5">
            Ended plans ({ended.length})
          </summary>
          <ul>
            {ended.slice(0, 20).map((sub) => (
              <SubRow
                key={sub.id}
                {...row(sub)}
                detail={[
                  REASON[sub.cancellation_reason] ?? sub.cancellation_reason,
                  `ended ${formatDate(sub.updated_at || sub.created_at)}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function SubRow({ sub, price, detail, tag, dim, children }: any) {
  const email = sub.clients?.user?.email;
  return (
    <li
      className="border-t border-[var(--border)] px-4 py-3.5 sm:px-5 lg:flex lg:items-center lg:justify-between lg:gap-4"
      style={{ opacity: dim ? 0.6 : 1 }}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[15px] font-semibold text-[var(--txt)]">
          <span className="truncate">{sub.clients?.company_name || email || "Customer"}</span>
          <Tag tone="blue">{planLabel(sub.plan)}</Tag>
          {tag}
        </p>
        <p className="mt-0.5 break-words text-[13px] text-[var(--txt2)]">
          {sub.clients?.company_name && email && <span className="block truncate">{email}</span>}
          <span className="num">${price} a month</span>, {detail}
        </p>
      </div>
      {children && (
        <div className="mt-3 flex flex-wrap gap-2 lg:mt-0 lg:flex-shrink-0 lg:justify-end">
          {children}
        </div>
      )}
    </li>
  );
}

/** The link behind every "Pay with PayPal" button on the site. */
function PayPalLink({ link, onSaved }: { link: string | null; onSaved: () => void }) {
  const [value, setValue] = useState(link ?? "");
  const [saving, setSaving] = useState(false);
  useEffect(() => setValue(link ?? ""), [link]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const url = paypalUrl(value);
    if (!url) {
      toast.error("Use a PayPal link, such as https://paypal.me/yourname");
      return;
    }
    setSaving(true);
    const { error } = await createClient()
      .from("platform_settings")
      .upsert({ key: "subscription_payment_link", value: url }, { onConflict: "key" });
    setSaving(false);
    if (error) {
      toast.error("Could not save the link.");
      return;
    }
    toast.success("PayPal link saved");
    onSaved();
  }

  return (
    <Panel title="PayPal link">
      <form onSubmit={save} className="px-4 pb-4 sm:px-5">
        <label htmlFor="paypal-link" className="mb-3 block text-[13px] text-[var(--txt2)]">
          Customers pay plans, credits and orders here. With a paypal.me link the amount is filled
          in for them.
        </label>
        <div className="flex gap-2">
          <input
            id="paypal-link"
            type="url"
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="https://paypal.me/yourname"
            className="input min-w-0 flex-1"
          />
          <button
            type="submit"
            disabled={saving || value.trim() === (link ?? "")}
            className={BTN_PRIMARY}
          >
            {saving ? "Saving" : "Save"}
          </button>
        </div>
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex min-h-[40px] items-center text-[13px] font-semibold text-[#2563EB]"
          >
            Open the link to test it
          </a>
        )}
      </form>
    </Panel>
  );
}

function AddPlan({
  prices,
  emails,
  onCreated,
}: {
  prices: Record<string, number>;
  emails: string[];
  onCreated: () => void;
}) {
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState("business");
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await post("/api/admin/subscriptions/create", { email: email.trim(), plan });
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      toast.error(data?.error || "Could not add the plan.");
      return;
    }
    toast.success("Plan added");
    setEmail("");
    onCreated();
  }

  return (
    <Panel title="Add a plan for a customer">
      <form onSubmit={create} className="space-y-2 px-4 pb-4 sm:px-5">
        <input
          type="email"
          required
          list="client-emails"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Customer email"
          placeholder="Customer email"
          className="input w-full"
        />
        <datalist id="client-emails">
          {emails.map((e) => (
            <option key={e} value={e} />
          ))}
        </datalist>
        <div className="flex gap-2">
          <select
            value={plan}
            onChange={(e) => setPlan(e.target.value)}
            aria-label="Plan"
            className="input min-w-0 flex-1"
          >
            {PLANS.map((p) => (
              <option key={p} value={p}>
                {planLabel(p)}: {PLAN_CONFIG[p].designs} designs, ${prices[p]}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy} className={BTN_PRIMARY}>
            {busy ? "Adding" : "Add plan"}
          </button>
        </div>
      </form>
    </Panel>
  );
}

function PlanPrices({ prices, onSaved }: { prices: Record<string, number>; onSaved: () => void }) {
  const saved = Object.fromEntries(PLANS.map((p) => [p, String(prices[p])]));
  const [values, setValues] = useState<Record<string, string>>(saved);
  const [saving, setSaving] = useState(false);
  const changed = PLANS.filter((p) => Number(values[p]) !== prices[p]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { error } = await createClient()
      .from("platform_settings")
      .upsert(
        changed.map((p) => ({ key: `plan_${p}_price`, value: values[p] })),
        { onConflict: "key" }
      );
    setSaving(false);
    if (error) {
      toast.error("Could not save the prices.");
      return;
    }
    toast.success("Plan prices saved");
    onSaved();
  }

  return (
    <Panel title="Plan prices">
      <form onSubmit={save} className="px-4 pb-4 sm:px-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PLANS.map((p) => (
            <label key={p} className="block text-sm font-semibold text-[var(--txt)]">
              {planLabel(p)}
              <span className="block text-[13px] font-normal text-[var(--txt2)]">
                {PLAN_CONFIG[p].designs} designs a month
              </span>
              <span className="relative mt-1.5 block">
                <span
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 -translate-y-1/2 font-normal text-[var(--txt2)]"
                >
                  $
                </span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={values[p]}
                  onChange={(e) => setValues((v) => ({ ...v, [p]: e.target.value }))}
                  className="input num w-full !pl-7 font-bold"
                />
              </span>
            </label>
          ))}
        </div>
        {changed.length > 0 && (
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? "Saving" : "Save prices"}
            </button>
            <button type="button" onClick={() => setValues(saved)} className={BTN_QUIET}>
              Undo
            </button>
          </div>
        )}
      </form>
    </Panel>
  );
}

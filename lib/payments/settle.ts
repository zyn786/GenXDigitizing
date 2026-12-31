// @ts-nocheck
/**
 * The one place an invoice becomes paid, for PayPal and for manual payments.
 *
 * The status change is a single conditional UPDATE, so when the PayPal return
 * page, its webhook and an admin all arrive at once, exactly one of them wins
 * and the credits, the receipt and the alerts happen once.
 *
 * Payment does NOT move the order. What it unlocks is the download, gated on
 * `invoices.status = 'paid'` by 006_payment_gating_rls.sql.
 */
import { findCreditPack } from "@/lib/credit-packs";
import { PLAN_CONFIG } from "@/lib/plans";
import { endOtherPlans } from "@/lib/subscriptions";
import { dropRenewalBills, renewalPlan, startNextMonth } from "@/lib/plan-renewal";
import { emailPaymentConfirmed } from "@/lib/email";
import { sendFilesReady } from "@/lib/email/files-ready";
import { notifyRole, notifyUser } from "@/lib/notify-helpers";
import { alertCustomer, alertOwner } from "@/lib/whatsapp/alerts";
import { buildInvoicePdf } from "@/lib/pdf/invoice-data";
import { encodePayment, PAYMENT_METHODS, type PaymentMethod } from "./method";
import { capturePayPalOrder, getPayPalOrder, type PayPalCapture } from "./paypal";

export type SettleResult = "paid" | "already_paid" | "not_payable" | "not_found" | "error";

const SELECT = `
  id, invoice_number, amount, currency, status, notes, payoneer_ref, client_id, order_id,
  orders ( id, order_number, status ),
  clients ( id, ltv, credit_balance, users ( id, full_name, email ) )
`;

/** "Subscription: starter plan (...)" from checkout. Renewals are read by renewalPlan. */
export function planFromNotes(notes: string | null | undefined): string | null {
  const plan = /^Subscription:\s*(\w+) plan/i.exec(notes ?? "")?.[1]?.toLowerCase();
  return plan && PLAN_CONFIG[plan] ? plan : null;
}

/**
 * The price a plan was sold at, which checkout wrote on the invoice's first
 * line. A price changed since then must not cost the customer their plan.
 */
export function planPriceFromNotes(notes: string | null | undefined): number | null {
  const plan = planFromNotes(notes) ?? renewalPlan(notes);
  if (!plan || !PLAN_CONFIG[plan]) return null;
  const quoted = /\$(\d+(?:\.\d+)?)\/month/.exec((notes ?? "").split("\n")[0])?.[1];
  return Number(quoted) || PLAN_CONFIG[plan].price;
}

export function creditsFromNotes(notes: string | null | undefined, amount: number): number | null {
  const count = /^Extra credits:\s*(\d+)\s*design credits/i.exec(notes ?? "")?.[1];
  const pack = count ? findCreditPack(count) : null;
  return pack && amount >= pack.price ? pack.count : null;
}

/**
 * Add to (or, for a refund, take from) a customer's lifetime value and credits.
 * Neither goes below zero. Returns how much the credit balance really moved.
 *
 * Compare-and-set on a fresh read, retried. The customer may be spending
 * credits, or paying another invoice, at this very moment, and writing back a
 * balance read earlier would undo that.
 */
async function adjustClient(db: any, clientId: string, amount: number, credits: number) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: row, error: rowErr } = await db
      .from("clients")
      .select("ltv, credit_balance")
      .eq("id", clientId)
      .maybeSingle();
    if (rowErr) throw new Error(rowErr.message);
    if (!row) throw new Error("customer record not found");
    const ltv = Math.max(0, Number(row.ltv ?? 0) + amount);
    const balance = Number(row.credit_balance ?? 0);
    const newBalance = Math.max(0, balance + credits);
    const update: Record<string, unknown> = {
      ltv,
      tier: ltv >= 500 ? "vip" : ltv >= 50 ? "active" : "new",
    };
    if (credits) update.credit_balance = newBalance;
    const { data: saved, error } = await db
      .from("clients")
      .update(update)
      .eq("id", clientId)
      .eq("ltv", row.ltv)
      .eq("credit_balance", row.credit_balance)
      .select("id");
    if (error) throw new Error(error.message);
    if (saved?.length) return newBalance - balance;
  }
  throw new Error("the balance kept changing");
}

export async function settleInvoice(
  db: any,
  input: {
    invoiceId: string;
    method: PaymentMethod;
    reference?: string | null;
    paidAt?: string;
    byStaff?: boolean;
  }
): Promise<SettleResult> {
  const { data: before, error: readErr } = await db
    .from("invoices")
    .select(SELECT)
    .eq("id", input.invoiceId)
    .maybeSingle();
  if (readErr) {
    console.error("[settle] read failed:", readErr.message);
    return "error";
  }
  if (!before) return "not_found";

  const now = new Date().toISOString();
  const { data: won, error: updErr } = await db
    .from("invoices")
    .update({
      status: "paid",
      paid_at: input.paidAt ?? now,
      payoneer_ref: encodePayment(input.method, input.reference),
      updated_at: now,
    })
    .eq("id", input.invoiceId)
    .in("status", ["pending", "failed"])
    .select("id");
  if (updErr) {
    console.error("[settle] update failed:", updErr.message);
    return "error";
  }
  if (!won?.length) {
    const { data: current } = await db
      .from("invoices")
      .select("status")
      .eq("id", input.invoiceId)
      .maybeSingle();
    return current?.status === "paid" ? "already_paid" : "not_payable";
  }

  // The money is recorded. Nothing below may undo that or stop the rest.
  const step = async (name: string, run: () => Promise<unknown>) => {
    try {
      await run();
    } catch (e) {
      console.error(`[settle] ${name} failed for`, before.invoice_number, e);
      await alertOwner({
        title: `Check invoice ${before.invoice_number}`,
        lines: [`It is paid, but this step failed: ${name}.`],
        path: "/admin/invoices",
      });
    }
  };

  const amount = Number(before.amount);
  const client = before.clients;
  const person = client?.users;
  const order = before.orders;
  const label = order?.order_number ?? before.invoice_number;
  const credits = creditsFromNotes(before.notes, amount);
  const plan = planFromNotes(before.notes);
  const planPaid = plan !== null && amount >= planPriceFromNotes(before.notes);
  const renewal = renewalPlan(before.notes);
  const renewalPrice = renewal && planPriceFromNotes(before.notes);
  const renewalPaid = Boolean(renewalPrice) && amount >= renewalPrice;
  let planActive = false;
  let renewed = false;
  let startedId: string | null = null;

  await step("update the customer balance", async () => {
    if (!client?.id) return;
    await adjustClient(db, client.id, amount, credits ?? 0);
  });

  // Paid, but the price no longer matches the plan or pack on sale. Someone has
  // to decide what the customer gets, so say so instead of granting nothing.
  const first = before.notes ?? "";
  if (
    (/^Extra credits:/i.test(first) && !credits) ||
    (/^Subscription:/i.test(first) && !planPaid) ||
    (renewal && !renewalPaid)
  ) {
    await step("grant what was bought", async () => {
      throw new Error("the invoice does not match a current plan or credit pack");
    });
  }

  if (planPaid) {
    await step("activate the plan", async () => {
      const { data, error } = await db
        .from("client_subscriptions")
        .update({
          status: "active",
          current_period_start: now,
          current_period_end: new Date(Date.now() + 30 * 86_400_000).toISOString(),
          updated_at: now,
        })
        .eq("client_id", before.client_id)
        .eq("plan", plan)
        .eq("status", "pending")
        .select("id");
      if (error) throw new Error(error.message);
      planActive = Boolean(data?.length);
      if (!planActive) throw new Error("no pending subscription for this plan");
      startedId = data[0].id;
    });
    // Only once the new plan runs, so the customer is never left without one.
    if (startedId) {
      await step("end the previous plan", async () => {
        await endOtherPlans(db, before.client_id, startedId);
        await dropRenewalBills(db, before.client_id);
      });
    }
  }

  if (renewalPaid) {
    await step("start the next month of the plan", async () => {
      await startNextMonth(db, before.client_id, renewal);
      renewed = true;
    });
  }

  const delivered = order?.status === "delivered";
  const customerBody = credits
    ? `We received your payment. ${credits} design credits are in your account.`
    : planActive
      ? `We received your payment. Your ${PLAN_CONFIG[plan].label} plan is active.`
      : renewed
        ? `We received your payment. The next month of your ${PLAN_CONFIG[renewal].label} plan is ready.`
        : delivered
          ? `Your payment for ${label} has been received. Your digitized files are ready to download.`
          : `Your payment for ${label} has been received. We will tell you when your files are ready.`;
  const adminBody = delivered
    ? `$${amount.toFixed(2)} by ${PAYMENT_METHODS[input.method]}. The client can now download the output files.`
    : `$${amount.toFixed(2)} by ${PAYMENT_METHODS[input.method]}.`;

  await Promise.all([
    step("notify the customer", async () => {
      if (!person?.id) return;
      await notifyUser(person.id, {
        type: "payment",
        title: "Payment confirmed",
        body: customerBody,
        action_url: order ? "/client/my-orders" : "/client/subscribe",
      });
    }),
    step("notify admins", () =>
      notifyRole("admin", {
        type: "payment",
        title: `Payment received: ${label}`,
        body: adminBody,
        action_url: "/admin/invoices",
      })
    ),
    step("send the receipt", async () => {
      if (!person?.email) return;
      if (order) {
        // The receipt travels with the files. Paid early, it waits for them.
        if (!delivered) return;
        const sent = await sendFilesReady(db, input.invoiceId);
        if (!sent.success) throw sent.error;
        return;
      }
      const pdf = await buildInvoicePdf(db, input.invoiceId).catch((e) => {
        console.error("[settle] receipt PDF failed, sending the email without it:", e);
        return null;
      });
      const result = await emailPaymentConfirmed({
        to: person.email,
        clientName: person.full_name ?? "there",
        item: credits
          ? `${credits} design credits`
          : plan
            ? `${PLAN_CONFIG[plan].label} plan`
            : PLAN_CONFIG[renewal]
              ? `${PLAN_CONFIG[renewal].label} plan, next month`
              : "Your plan",
        invoiceNumber: before.invoice_number,
        amount,
        currency: before.currency ?? "USD",
        payment: [PAYMENT_METHODS[input.method], input.reference].filter(Boolean).join(" "),
        pdf: pdf?.buffer,
      });
      if (result && result.success === false) throw new Error(String(result.error));
    }),
    order?.order_number
      ? alertCustomer(db, {
          clientId: before.client_id,
          name: person?.full_name,
          orderNumber: order.order_number,
          update: delivered ? "paid" : "paid_early",
        })
      : null,
    // Whoever records a manual payment already knows about it.
    input.method === "paypal" && !input.byStaff
      ? alertOwner({
          title: `PayPal payment ${label}`,
          lines: [`$${amount.toFixed(2)}`, `Client: ${person?.full_name ?? "Client"}`],
          path: "/admin/invoices",
        })
      : null,
  ]);

  return "paid";
}

// ── Refunds ─────────────────────────────────────────────────

export type RefundResult =
  | "refunded"
  | "already_refunded"
  | "not_refundable"
  | "not_found"
  | "error";

/** The plan an invoice paid for, first month or renewal. */
const anyPlan = (notes: string | null | undefined) =>
  /^Subscription(?: renewal)?:\s*(\w+) plan/i.exec(notes ?? "")?.[1]?.toLowerCase() ?? null;

/**
 * Record a full refund and take back what the payment bought: unused credits
 * and the plan. Like settleInvoice, one conditional UPDATE decides who does it,
 * so a repeated webhook cannot take credits twice. `changes` says what happened
 * in words, for whoever is told about the refund.
 */
export async function refundInvoice(
  db: any,
  invoiceId: string
): Promise<{ result: RefundResult; changes: string[] }> {
  const { data: inv, error: readErr } = await db
    .from("invoices")
    .select(
      "id, invoice_number, amount, status, notes, payoneer_ref, client_id, order_id, created_at, clients ( id, users ( id ) )"
    )
    .eq("id", invoiceId)
    .maybeSingle();
  if (readErr) {
    console.error("[refund] read failed:", readErr.message);
    return { result: "error", changes: [] };
  }
  if (!inv) return { result: "not_found", changes: [] };

  const now = new Date().toISOString();
  const { data: won, error: updErr } = await db
    .from("invoices")
    .update({ status: "refunded", updated_at: now })
    .eq("id", invoiceId)
    .eq("status", "paid")
    .select("id");
  if (updErr) {
    console.error("[refund] update failed:", updErr.message);
    return { result: "error", changes: [] };
  }
  if (!won?.length) {
    const { data: current } = await db
      .from("invoices")
      .select("status")
      .eq("id", invoiceId)
      .maybeSingle();
    return {
      result: current?.status === "refunded" ? "already_refunded" : "not_refundable",
      changes: [],
    };
  }

  const changes: string[] = [];
  const step = async (name: string, run: () => Promise<unknown>) => {
    try {
      await run();
    } catch (e) {
      console.error(`[refund] ${name} failed for`, inv.invoice_number, e);
      changes.push(`Check by hand, this failed: ${name}.`);
    }
  };

  const amount = Number(inv.amount);
  const credits = creditsFromNotes(inv.notes, amount);
  const plan = anyPlan(inv.notes);
  let taken = 0;
  let planEnded = false;

  await step("update the customer balance", async () => {
    if (!inv.clients?.id) return;
    // Every paid invoice counts toward the total (migration 072). Credits are
    // different: without a payment reference nothing shows they were ever added.
    if (!inv.payoneer_ref) {
      await adjustClient(db, inv.clients.id, -amount, 0);
      if (credits) changes.push("Check the credits on this account. They were not changed.");
      return;
    }
    taken = -(await adjustClient(db, inv.clients.id, -amount, -(credits ?? 0)));
    if (credits) changes.push(`${taken} of ${credits} credits taken back.`);
    if (credits && taken < credits) changes.push(`${credits - taken} were already used.`);
  });

  if (plan) {
    await step("end the plan", async () => {
      // A later month that is paid for keeps the plan running.
      const { data: later, error: laterErr } = await db
        .from("invoices")
        .select("id, notes")
        .eq("client_id", inv.client_id)
        .eq("status", "paid")
        .gt("created_at", inv.created_at);
      if (laterErr) throw new Error(laterErr.message);
      if (later?.some((l: any) => anyPlan(l.notes) === plan)) {
        changes.push("The plan stays active because a later month is paid.");
        return;
      }
      // The invoice is written just after its plan, so a plan started later is
      // a different purchase.
      const { data, error } = await db
        .from("client_subscriptions")
        .update({ status: "cancelled", cancellation_reason: "refunded", updated_at: now })
        .eq("client_id", inv.client_id)
        .eq("plan", plan)
        .in("status", ["active", "paused", "cancellation_requested"])
        .lte("created_at", inv.created_at)
        .select("id");
      if (error) throw new Error(error.message);
      planEnded = Boolean(data?.length);
      changes.push(planEnded ? "The plan has ended." : "No running plan to end.");
    });
  }

  await step("notify the customer", async () => {
    if (!inv.clients?.users?.id) return;
    await notifyUser(inv.clients.users.id, {
      type: "payment",
      title: "Payment refunded",
      body: [
        `Your payment for invoice ${inv.invoice_number} was refunded.`,
        planEnded && `Your ${PLAN_CONFIG[plan]?.label ?? plan} plan has ended.`,
        taken > 0 && `${taken} unused credits were removed.`,
      ]
        .filter(Boolean)
        .join(" "),
      action_url: "/client/invoices",
    });
  });

  return { result: "refunded", changes };
}
// ── PayPal ──────────────────────────────────────────────────

const sameMoney = (
  a: { amount: string; currency: string },
  inv: { amount: unknown; currency?: string }
) =>
  Number(a.amount).toFixed(2) === Number(inv.amount).toFixed(2) &&
  a.currency === (inv.currency ?? "USD");

/** Record a finished capture. Used by the return page and by the webhook. */
export async function settlePayPalCapture(db: any, capture: PayPalCapture): Promise<SettleResult> {
  if (capture.status !== "COMPLETED" || !capture.invoiceId) return "not_payable";

  const { data: inv, error } = await db
    .from("invoices")
    .select("id, invoice_number, amount, currency, status, payoneer_ref")
    .eq("id", capture.invoiceId)
    .maybeSingle();
  if (error) return "error";

  const flag = (why: string) =>
    alertOwner({
      title: "PayPal payment needs a look",
      lines: [why, `PayPal transaction ${capture.id}: ${capture.amount} ${capture.currency}`],
      path: "/admin/invoices",
    });

  if (!inv) {
    await flag("No invoice matches this payment.");
    return "not_found";
  }
  if (inv.status === "paid") {
    if (inv.payoneer_ref !== encodePayment("paypal", capture.id)) {
      await flag(
        `${inv.invoice_number} was already paid. This looks like a second payment to refund.`
      );
    }
    return "already_paid";
  }
  if (!sameMoney(capture, inv)) {
    await flag(
      `${inv.invoice_number} is for ${inv.amount} ${inv.currency ?? "USD"}. The amounts differ.`
    );
    return "not_payable";
  }

  const result = await settleInvoice(db, {
    invoiceId: inv.id,
    method: "paypal",
    reference: capture.id,
  });
  if (result === "not_payable")
    await flag(`${inv.invoice_number} is ${inv.status} and cannot be paid.`);
  return result;
}

export type PayPalOutcome = "success" | "pending" | "failed";

/** The customer approved in PayPal: take the money, but only if it is still owed. */
export async function completePayPalOrder(db: any, orderId: string): Promise<PayPalOutcome> {
  const order = await getPayPalOrder(orderId);
  let capture = order.capture;

  if (!capture) {
    if (order.status !== "APPROVED" || !order.invoiceId) return "failed";
    const { data: inv } = await db
      .from("invoices")
      .select("status, amount, currency")
      .eq("id", order.invoiceId)
      .maybeSingle();
    // Checked before charging, so a second tab cannot pay the same invoice twice.
    if (inv?.status === "paid") return "success";
    if (!inv || !["pending", "failed"].includes(inv.status) || !sameMoney(order, inv))
      return "failed";
    capture = await capturePayPalOrder(orderId);
  }

  if (!capture) return "failed";
  // eCheck or a PayPal review. The webhook finishes the job when it clears.
  if (capture.status === "PENDING") return "pending";
  const result = await settlePayPalCapture(db, capture);
  if (result === "paid" || result === "already_paid") return "success";
  // Money was taken but not recorded: never tell the customer to pay again.
  return capture.status === "COMPLETED" ? "pending" : "failed";
}

/**
 * Plan emails. Each returns the result of sending it, never throws, and must be
 * awaited (see ./send).
 */
import { APP_URL, baseLayout, button, details, esc, list, money, p, small } from "./layout";
import { sendEmail } from "./send";

const PLAN_PAGE = `${APP_URL}/client/subscribe`;
const NEW_ORDER = `${APP_URL}/client/new-order`;

const REASONS: Record<string, string> = {
  too_expensive: "Too expensive",
  not_enough_designs: "Not enough designs",
  found_alternative: "Found an alternative",
  not_using_enough: "Not using it enough",
  poor_quality: "Quality concerns",
  plan_change: "Changed to a different plan",
  other: "Other",
};

/** The subject is also the heading. */
const send = (to: string, subject: string, preview: string, body: string) =>
  sendEmail({ to, subject, html: baseLayout(body, subject, preview) });

const planRows = (
  plan: string,
  price: number,
  designs: number
): [string, string | number | null][] => [
  ["Plan", plan],
  ["Price", `${money(price)} a month`],
  ["Designs", `${designs} a month`],
];

export function emailSubscriptionRequested(
  to: string,
  planLabel: string,
  price: number,
  designs: number
) {
  return send(
    to,
    `Your ${planLabel} plan request`,
    "It starts once your payment is confirmed",
    p("We have your plan request. The plan starts once your payment is confirmed.") +
      details(planRows(planLabel, price, designs)) +
      button(`${APP_URL}/client/invoices`, "Pay for your plan")
  );
}

/** Also the receipt, when there is an invoice number. */
export function emailSubscriptionApproved(
  to: string,
  planLabel: string,
  price: number,
  designs: number,
  invoiceNumber?: string,
  features?: string[]
) {
  return send(
    to,
    `Your ${planLabel} plan is active`,
    `${designs} designs ready to use`,
    p(`Your plan is active and your ${designs} designs are ready to use.`) +
      details([...planRows(planLabel, price, designs), ["Invoice", invoiceNumber ?? null]]) +
      (features?.length ? p("Your plan includes:") + list(features) : "") +
      button(NEW_ORDER, "Place an order")
  );
}

export function emailSubscriptionRenewing(
  to: string,
  planLabel: string,
  price: number,
  daysLeft: number,
  designsRemaining: number
) {
  return send(
    to,
    `Your ${planLabel} plan renews in ${daysLeft} days`,
    `${money(price)}, ${designsRemaining} designs left`,
    p(
      `Your plan renews in ${daysLeft} days for ${money(price)}. You have ${designsRemaining} designs left this month.`
    ) +
      button(PLAN_PAGE, "See your plan") +
      small("Do not want to renew? You can cancel on that page.")
  );
}

export function emailSubscriptionRenewed(
  to: string,
  planLabel: string,
  price: number,
  designs: number
) {
  return send(
    to,
    `Your ${planLabel} plan has renewed`,
    `${designs} new designs, invoice for ${money(price)}`,
    p(`Your new month has started. The invoice for ${money(price)} is due in 7 days.`) +
      details(planRows(planLabel, price, designs)) +
      button(`${APP_URL}/client/invoices`, "Pay the invoice")
  );
}

export function emailPaymentLinkSent(
  to: string,
  planLabel: string,
  price: number,
  designs: number,
  paymentLink: string
) {
  return send(
    to,
    `Payment link for your ${planLabel} plan`,
    `Pay ${money(price)} to start your plan`,
    p("Your payment link is ready. The plan starts once your payment is confirmed.") +
      details(planRows(planLabel, price, designs)) +
      button(paymentLink, `Pay ${money(price)}`)
  );
}

export function emailCancelRequested(
  to: string,
  planLabel: string,
  reason?: string,
  notes?: string | null
) {
  return send(
    to,
    `Your request to cancel the ${planLabel} plan`,
    "Your plan stays active until we confirm",
    p(
      "We have your request to cancel and will confirm it by email. Your plan stays active until then."
    ) +
      details([
        ["Plan", planLabel],
        ["Reason", reason ? (REASONS[reason] ?? reason) : null],
        ["Your note", notes],
      ]) +
      button(PLAN_PAGE, "See your plan")
  );
}

export function emailSubscriptionCancelled(
  to: string,
  planLabel: string,
  reason?: string,
  notes?: string | null
) {
  return send(
    to,
    `Your ${planLabel} plan is cancelled`,
    "You can start again at any time",
    p(`Your ${esc(planLabel)} plan has been cancelled.`) +
      // Internal codes such as "cancelled_by_admin" mean nothing to a customer.
      details([
        ["Reason", reason ? REASONS[reason] : null],
        ["Note", notes],
      ]) +
      p("You can start a plan again at any time.") +
      button(PLAN_PAGE, "See plans")
  );
}

export function emailSubscriptionExpiring(
  to: string,
  planLabel: string,
  daysLeft: number,
  designsRemaining: number
) {
  const days = `${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
  return send(
    to,
    `Your ${planLabel} plan ends in ${days}`,
    `${designsRemaining} designs left to use`,
    p(`Your plan ends in ${days}. You have ${designsRemaining} designs left to use.`) +
      button(PLAN_PAGE, "Keep your plan")
  );
}

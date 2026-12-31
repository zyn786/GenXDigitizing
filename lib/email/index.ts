/**
 * Every order, lead and account email. Plan emails are in ./subscription.
 *
 * Each function builds the message and returns the result of sending it. None
 * throws, and every caller must await it (see ./send).
 */
import { SITE_INFO } from "@/lib/site-config";
import {
  APP_URL,
  baseLayout,
  button,
  details,
  esc,
  firstName,
  hello,
  list,
  money,
  p,
  quote,
  small,
} from "./layout";
import { sendEmail } from "./send";

export { baseLayout } from "./layout";

// Trustpilot emails a review invitation to the customer of any message copied to
// this address, so it goes on one email only: the finished order.
const TRUSTPILOT_BCC = "genxdigitizing.com+a5c28d839b@invite.trustpilot.com";
const WHATSAPP = `https://wa.me/${SITE_INFO.whatsapp}`;

export function emailOrderSubmitted(m: {
  to: string;
  clientName: string;
  orderNumber: string;
  designName?: string | null;
  serviceName?: string | null;
  size?: string | null;
  format?: string | null;
  price: number;
  /** Paid with plan designs or credits, so there will be nothing to pay. */
  usesCredits?: boolean;
  estimatedDelivery: string;
}) {
  const free = m.usesCredits || m.price <= 0;
  return sendEmail({
    to: m.to,
    subject: `We have your order ${m.orderNumber}`,
    html: baseLayout(
      hello(m.clientName) +
        p("Thank you for your order. Please check the details below.") +
        details([
          ["Order", m.orderNumber],
          ["Design", m.designName],
          ["Service", m.serviceName],
          ["Size", m.size],
          ["Format", m.format],
          ["Price", m.usesCredits ? "Paid with your designs" : money(m.price)],
          ["Expected", m.estimatedDelivery],
        ]) +
        p("<strong>What happens next</strong>") +
        list(
          [
            "A designer digitizes your artwork.",
            "We check the file before you see it.",
            free
              ? "We email you when your files are ready to download."
              : "We email you when your files are ready, with the invoice. You pay nothing before that.",
          ],
          "ol"
        ) +
        button(`${APP_URL}/client/my-orders`, "See your order") +
        small("Is something wrong? Reply to this email as soon as you can and we will correct it."),
      "We have your order",
      `${m.designName || m.orderNumber}, expected ${m.estimatedDelivery}`
    ),
  });
}

/** We wrote to the customer on their order. */
export function emailOrderMessage(m: {
  to: string;
  clientName: string | null | undefined;
  orderNumber: string;
  orderId: string;
  text: string;
}) {
  return sendEmail({
    to: m.to,
    subject: `New message about your order ${m.orderNumber}`,
    html: baseLayout(
      hello(m.clientName) +
        p(`We wrote to you about order <strong>${esc(m.orderNumber)}</strong>:`) +
        quote(m.text) +
        button(`${APP_URL}/client/my-orders/${m.orderId}#messages`, "Open and answer") +
        small("You can also reply to this email."),
      "You have a new message",
      m.text.slice(0, 120)
    ),
  });
}

/**
 * The files are ready. Unpaid: what to pay, with the invoice. Paid: the download
 * and the receipt. Use sendFilesReady, which fills this in from the invoice.
 */
export function emailFilesReady(m: {
  to: string;
  clientName: string;
  orderNumber: string;
  designName?: string | null;
  /** The files are a corrected version of ones already delivered. */
  revised?: boolean;
  /** Null when there was nothing to pay. */
  invoice: {
    id: string;
    number: string;
    amount: number;
    currency: string;
    paid: boolean;
    payment?: string | null;
  } | null;
  pdf?: Buffer;
}) {
  const inv = m.invoice;
  const due = inv !== null && !inv.paid;
  const total = inv ? money(inv.amount, inv.currency) : "";
  const title = m.revised ? "Your changes are done" : "Your files are ready";
  const next = due
    ? `Pay ${total} to download them. We confirm the payment, then the download opens.`
    : "You can download them now.";
  return sendEmail({
    to: m.to,
    subject: `${title}${inv?.paid ? ", with your receipt" : ""}: ${m.orderNumber}`,
    html: baseLayout(
      hello(m.clientName) +
        p(
          `${m.designName ? `The files for <strong>${esc(m.designName)}</strong>` : "Your files"} are finished and checked. ${next}`
        ) +
        (due
          ? button(`${APP_URL}/client/invoices?pay=${inv.id}`, `Pay ${total}`)
          : button(`${APP_URL}/client/my-orders`, "Download your files")) +
        (inv
          ? p(`<strong>${inv.paid ? "Receipt" : "Invoice"}</strong>`) +
            details([
              ["Order", m.orderNumber],
              ["Invoice", inv.number],
              [inv.paid ? "Paid" : "To pay", total],
              ["Paid by", inv.paid ? inv.payment : null],
            ])
          : details([["Order", m.orderNumber]])) +
        (m.pdf ? small(`Your ${inv?.paid ? "receipt" : "invoice"} is attached as a PDF.`) : "") +
        small("Need a change? Ask for it on the order page. Revisions are free."),
      title,
      due ? `Pay ${total} to download them` : "Download them from your account"
    ),
    attachments:
      m.pdf && inv
        ? [{ filename: `${inv.paid ? "receipt" : "invoice"}-${inv.number}.pdf`, content: m.pdf }]
        : undefined,
    // With money still due this email comes twice. Invite the review once, when
    // the customer can actually open the files.
    bcc: m.revised || due ? undefined : TRUSTPILOT_BCC,
  });
}

export function emailOrderCancelled(m: {
  to: string;
  clientName: string;
  orderNumber: string;
  designName?: string | null;
  /** Already paid, if anything. */
  paid?: number;
}) {
  const paid = m.paid ?? 0;
  return sendEmail({
    to: m.to,
    subject: `Order ${m.orderNumber} is cancelled`,
    html: baseLayout(
      hello(m.clientName) +
        p("We have stopped work on this order.") +
        details([
          ["Order", m.orderNumber],
          ["Design", m.designName],
          ["You paid", paid > 0 ? money(paid) : null],
        ]) +
        p(
          paid > 0
            ? "Reply to this email about your payment and we will sort it out with you."
            : "You have nothing to pay for it."
        ) +
        p("Did you not expect this? Reply to this email and we will look into it.") +
        button(`${APP_URL}/client/new-order`, "Place a new order"),
      "Your order is cancelled",
      paid > 0 ? "About your payment" : "There is nothing to pay"
    ),
  });
}

/** For plans and design packs. An order's receipt comes with its files. */
export function emailPaymentConfirmed(m: {
  to: string;
  clientName: string;
  item: string;
  invoiceNumber: string;
  amount: number;
  currency: string;
  payment?: string | null;
  pdf?: Buffer;
}) {
  const total = money(m.amount, m.currency);
  return sendEmail({
    to: m.to,
    subject: `Your receipt ${m.invoiceNumber}`,
    html: baseLayout(
      hello(m.clientName) +
        p(`We received your payment of ${total}. Thank you.`) +
        details([
          ["For", m.item],
          ["Invoice", m.invoiceNumber],
          ["Paid", total],
          ["Paid by", m.payment],
        ]) +
        button(`${APP_URL}/client/new-order`, "Place an order") +
        (m.pdf ? small("Your receipt is attached as a PDF.") : ""),
      "Payment received",
      `${total} for ${m.item}`
    ),
    attachments: m.pdf
      ? [{ filename: `receipt-${m.invoiceNumber}.pdf`, content: m.pdf }]
      : undefined,
  });
}

/** To the designer, or to admins when nobody is assigned. */
export function emailRevisionRequested(m: {
  to: string | string[];
  clientName: string;
  orderNumber: string;
  revisionNotes: string;
  /** Where the reader works on it. */
  path?: string;
}) {
  return sendEmail({
    to: m.to,
    subject: `Changes requested on ${m.orderNumber}`,
    html: baseLayout(
      p(`${esc(m.clientName)} asked for changes to order ${esc(m.orderNumber)}:`) +
        quote(m.revisionNotes) +
        button(`${APP_URL}${m.path ?? "/admin/orders"}`, "Open the order"),
      "Changes requested",
      m.revisionNotes.slice(0, 120)
    ),
  });
}

export function emailNewOrderAlert(m: {
  to: string | string[];
  orderNumber: string;
  clientName: string;
  designName?: string | null;
  serviceName: string;
  price: string;
  turnaround: string;
  /** Set when something about the order needs fixing by hand. */
  warning?: string | null;
  orderId: string;
}) {
  return sendEmail({
    to: m.to,
    subject: `New order ${m.orderNumber}`,
    html: baseLayout(
      p("A new order needs a designer.") +
        (m.warning ? p(`<strong>Check this order:</strong> ${esc(m.warning)}`) : "") +
        details([
          ["Order", m.orderNumber],
          ["Customer", m.clientName],
          ["Design", m.designName],
          ["Service", m.serviceName],
          ["Price", m.price],
          ["Speed", m.turnaround],
        ]) +
        button(`${APP_URL}/admin/orders/${m.orderId}`, "Assign a designer"),
      "New order",
      `${m.serviceName} for ${m.clientName}`
    ),
  });
}

export function emailWelcome(m: { to: string; clientName: string }) {
  return sendEmail({
    to: m.to,
    subject: "Your GenX Digitizing account is ready",
    html: baseLayout(
      hello(m.clientName) +
        p("Your account is ready. This is how an order works:") +
        list(
          [
            "Upload your artwork. Any format is fine.",
            "Tell us the size, the placement and how soon you need it.",
            "We digitize it and email you when it is ready.",
            "You pay, then download your files. Revisions are free.",
          ],
          "ol"
        ) +
        button(`${APP_URL}/client/new-order`, "Place your first order") +
        small(
          `Not sure what to order? Reply with your artwork, or <a href="${WHATSAPP}" style="color:#2563EB;">message us on WhatsApp</a>, and we will tell you the price.`
        ),
      "Your account is ready",
      "How ordering works, in four steps"
    ),
  });
}

export function emailSLAWarning(m: {
  to: string | string[];
  orderNumber: string;
  clientName: string;
  designerName: string;
  hoursLeft: number;
}) {
  const hours = Math.max(1, Math.round(Math.abs(m.hoursLeft)));
  const time =
    hours < 48 ? `${hours} hour${hours === 1 ? "" : "s"}` : `${Math.round(hours / 24)} days`;
  const late = m.hoursLeft < 0;
  const state = late ? `${time} late` : `due in ${time}`;
  return sendEmail({
    to: m.to,
    subject: `${m.orderNumber} is ${state}`,
    html: baseLayout(
      p(`Order ${esc(m.orderNumber)} is ${state}.`) +
        details([
          ["Customer", m.clientName],
          ["Designer", m.designerName],
        ]) +
        button(`${APP_URL}/designer/tasks`, "Open your tasks"),
      late ? "Order is late" : "Order due soon",
      late ? state : `${time} left`
    ),
  });
}

export function emailDesignerTaskAssigned(m: {
  to: string;
  designerName: string;
  orderNumber: string;
  serviceName: string;
  turnaround: string;
  /** ISO time, or empty when the order has no deadline. */
  deadline?: string | null;
}) {
  const due = m.deadline ? new Date(m.deadline) : null;
  return sendEmail({
    to: m.to,
    subject: `New task: ${m.orderNumber}`,
    html: baseLayout(
      hello(m.designerName) +
        p("A new order is assigned to you.") +
        details([
          ["Order", m.orderNumber],
          ["Design", m.serviceName],
          ["Speed", m.turnaround],
          [
            "Due",
            due && !Number.isNaN(due.getTime())
              ? `${due.toLocaleString("en-US", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })} UTC`
              : null,
          ],
        ]) +
        button(`${APP_URL}/designer/tasks`, "Open your tasks"),
      "New task",
      `${m.serviceName}, ${m.turnaround}`
    ),
  });
}

/**
 * To someone who asked for a price without an account. It is their only written
 * proof that we have the request, so it says only what is true: the reference is
 * real, and a failed upload is reported as one.
 *
 * Anyone can type any address into that form, so nothing they typed may reach
 * the email unescaped.
 */
export function emailRequestReceived(m: {
  to: string;
  name: string;
  reference: string;
  /** What they asked about: "Cap Digitizing", a design name. */
  subject?: string | null;
  /** Whether the files arrived. Undefined when none were sent. */
  artworkReceived?: boolean;
  viaUpload?: boolean;
}) {
  return sendEmail({
    to: m.to,
    subject: `We have your request ${m.reference}`,
    html: baseLayout(
      hello(m.name) +
        p("Thank you. We have your request and will reply to this email with a price.") +
        details([
          ["Reference", m.reference],
          ["For", m.subject],
          ["Artwork", m.artworkReceived ? "Received" : null],
        ]) +
        (m.artworkReceived === false
          ? p(
              "<strong>Your files did not finish uploading.</strong> Please reply to this email with the artwork attached."
            )
          : "") +
        p("You do not need an account, and you pay nothing until you approve the price.") +
        button(WHATSAPP, "Message us on WhatsApp") +
        small("Anything to add, such as a size or a deadline? Reply to this email."),
      "We have your request",
      `Your reference is ${m.reference}`
    ),
  });
}

/**
 * A nudge when a lead has gone quiet. Easy to ignore on purpose: no countdown
 * and no invented urgency. The engine never sends a third.
 */
export function emailFollowUp(m: {
  to: string;
  name: string;
  /** 1 = first nudge, 2 = final. */
  sequence: number;
  subject?: string | null;
  reference?: string | null;
}) {
  const about = m.subject ? ` about ${esc(m.subject)}` : "";
  const first = m.sequence <= 1;
  return sendEmail({
    to: m.to,
    subject: first
      ? `Do you still need ${m.subject || "your design digitized"}?`
      : `Closing your request${m.reference ? ` ${m.reference}` : ""}`,
    html: baseLayout(
      hello(m.name) +
        p(
          first
            ? `You wrote to us${about}. Do you still need it? Reply to this email and we will pick it up from there.`
            : `We have not heard back${about}, so we will not email you about it again. If you need it later, reply to this email.`
        ) +
        (first ? p("If you no longer need it, tell us and we will stop writing.") : "") +
        button(WHATSAPP, "Message us on WhatsApp") +
        (m.reference ? small(`Your reference is ${esc(m.reference)}.`) : ""),
      first ? "Do you still need this?" : "Closing your request",
      first ? "Reply and we will pick it up" : "You can still reply later"
    ),
  });
}

/** A message a person on the team wrote to a lead. */
export function emailLeadMessage(m: {
  to: string;
  name?: string | null;
  subject: string;
  message: string;
}) {
  const body = esc(m.message).replace(/\r?\n/g, "<br/>");
  // Most drafts already open with a greeting. Do not greet twice.
  const greets = /^\s*(hi|hello|hey|dear)\b/i.test(m.message);
  return sendEmail({
    to: m.to,
    from: "support@genxdigitizing.com",
    subject: m.subject,
    html: baseLayout((greets ? "" : hello(m.name)) + p(body), m.subject),
  });
}

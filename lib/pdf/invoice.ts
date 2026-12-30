// @ts-nocheck
/** Invoice PDF, drawn with PDFKit. One A4 page. */
import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { SITE_INFO } from "@/lib/site-config";

export interface InvoiceData {
  invoiceNumber: string;
  orderNumber: string;
  issuedAt: string;
  dueAt: string;
  paidAt?: string;
  status: string;

  clientName: string;
  clientEmail: string;
  clientCompany: string;
  clientCountry: string;

  /** What is being paid for. Falls back to the service fields below. */
  itemTitle?: string;
  itemDetails?: string[];
  serviceName?: string;
  serviceSize?: string;
  turnaround?: string;
  outputFormat?: string;

  amount: number;
  currency: string;

  payment?: { label: string; reference: string } | null;
  payUrl?: string;
  acceptsPayPal?: boolean;
  manualDetails?: string | null;

  companyName: string;
  companyEmail: string;
  companyWebsite: string;
}

const INK = "#0F2647";
const TEXT = "#1F2937";
const MUTED = "#5B6472";
const LINE = "#D8DEE7";
const THREAD = "#F97316";
const BLUE = "#2563EB";
const TONE = {
  paid: { label: "Paid", color: "#15803D", bg: "#E9F8EF" },
  pending: { label: "Unpaid", color: "#C2410C", bg: "#FFF3E8" },
  failed: { label: "Payment failed", color: "#B91C1C", bg: "#FDECEC" },
  refunded: { label: "Refunded", color: "#475569", bg: "#EEF1F5" },
};

const date = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : "";

function money(amount: number, currency: string) {
  const n = amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "USD" ? `$${n}` : `${n} ${currency}`;
}

function asset(...parts: string[]): Buffer | null {
  try {
    return fs.readFileSync(path.join(process.cwd(), ...parts));
  } catch {
    return null;
  }
}

async function loadLogo(): Promise<Buffer | null> {
  const local = asset("public", "images", "black_logo.png");
  if (local) return local;
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/images/black_logo.png`, {
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  } catch {}
  return null;
}

/**
 * Brand fonts when the files are deployed (next.config.mjs traces them), and
 * Helvetica when they are not. A missing font must never cost a receipt.
 */
function registerFonts(doc: any) {
  const pick = (name: string, file: string, fallback: string) => {
    const data = asset("lib", "pdf", "fonts", file);
    if (!data) return fallback;
    try {
      doc.registerFont(name, data);
      doc.font(name);
      return name;
    } catch {
      return fallback;
    }
  };
  return {
    display: pick("Display", "Archivo-Bold.ttf", "Helvetica-Bold"),
    text: pick("Text", "Inter-Regular.ttf", "Helvetica"),
    strong: pick("Strong", "Inter-SemiBold.ttf", "Helvetica-Bold"),
  };
}

export async function generateInvoicePDF(data: InvoiceData): Promise<Buffer> {
  const logo = await loadLogo();

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      info: { Title: `Invoice ${data.invoiceNumber}`, Author: data.companyName },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const F = registerFonts(doc);
    const W = doc.page.width;
    const H = doc.page.height;
    const M = 52;
    const R = W - M;
    const paid = data.status === "paid";
    const tone = TONE[data.status] ?? TONE.pending;
    const total = money(data.amount, data.currency);

    const text = (s: string, x: number, y: number, o: any = {}) => {
      const { font = F.text, size = 9.5, color = TEXT, ...rest } = o;
      doc
        .font(font)
        .fontSize(size)
        .fillColor(color)
        .text(s, x, y, { lineBreak: false, ...rest });
    };
    const right = (s: string, y: number, o: any = {}) =>
      text(s, R - 260, y, { width: 260, align: "right", ...o });
    const stitch = (y: number, color = LINE) =>
      doc
        .moveTo(M, y)
        .lineTo(R, y)
        .lineWidth(1)
        .dash(5, { space: 4 })
        .strokeColor(color)
        .stroke()
        .undash();

    // ── Header: logo on white (it is a black logo) and the document name
    let drewLogo = false;
    if (logo) {
      try {
        doc.image(logo, M, 46, { fit: [150, 44] });
        drewLogo = true;
      } catch {}
    }
    if (!drewLogo) text(data.companyName, M, 54, { font: F.display, size: 18, color: INK });
    right("Invoice", 44, { font: F.display, size: 26, color: INK });
    right(data.invoiceNumber, 77, { font: F.strong, size: 10, color: MUTED });
    stitch(112, THREAD);

    // ── The one thing most people open this for
    text(paid ? "Amount paid" : data.status === "pending" ? "Amount due" : "Amount", M, 136, {
      color: MUTED,
    });
    text(total, M, 152, { font: F.display, size: 36, color: INK });
    doc.font(F.strong).fontSize(9.5);
    const pill = doc.widthOfString(tone.label) + 22;
    doc.roundedRect(M, 200, pill, 20, 10).fill(tone.bg);
    text(tone.label, M + 11, 205, { font: F.strong, color: tone.color });

    const facts = [
      data.orderNumber && ["Order", data.orderNumber],
      ["Issued", date(data.issuedAt)],
      paid ? ["Paid on", date(data.paidAt)] : ["Due", date(data.dueAt)],
      paid && data.payment && ["Paid with", data.payment.label],
    ].filter(Boolean);
    facts.forEach(([k, v], i) => {
      text(k, 350, 138 + i * 20, { color: MUTED });
      right(v || "-", 138 + i * 20, { font: F.strong });
    });

    // ── From and to
    let y = 252;
    const party = (title: string, x: number, lines: string[]) => {
      text(title, x, y, { color: MUTED });
      lines.filter(Boolean).forEach((line, i) =>
        text(line, x, y + 17 + i * 15, {
          font: i === 0 ? F.strong : F.text,
          color: i === 0 ? INK : TEXT,
          size: i === 0 ? 11 : 9.5,
          width: 230,
          height: 14,
          ellipsis: true,
        })
      );
    };
    const a = SITE_INFO.address;
    party("Billed to", M, [
      data.clientCompany || data.clientName || "Customer",
      data.clientCompany && data.clientName !== data.clientCompany ? data.clientName : "",
      data.clientEmail,
      data.clientCountry,
    ]);
    party("From", 350, [
      data.companyName,
      a.street,
      `${a.city}, ${a.region} ${a.postalCode}`,
      data.companyEmail,
    ]);

    // ── Line item
    y = 356;
    text("Description", M, y, { color: MUTED });
    right("Amount", y, { color: MUTED });
    doc
      .moveTo(M, y + 18)
      .lineTo(R, y + 18)
      .lineWidth(1)
      .strokeColor(INK)
      .stroke();
    y += 32;
    const title = data.itemTitle ?? data.serviceName ?? "Digitizing services";
    const details =
      data.itemDetails ??
      [
        data.serviceSize,
        data.turnaround,
        data.outputFormat && `Format: ${data.outputFormat}`,
      ].filter(Boolean);
    doc
      .font(F.strong)
      .fontSize(12)
      .fillColor(INK)
      .text(title, M, y, { width: 340, height: 32, ellipsis: true });
    const titleBottom = doc.y;
    right(total, y, { font: F.strong, size: 12, color: INK });
    if (details.length) {
      doc
        .font(F.text)
        .fontSize(9.5)
        .fillColor(MUTED)
        .text(details.join("   ·   "), M, titleBottom + 4, {
          width: 340,
          height: 28,
          ellipsis: true,
        });
      y = doc.y;
    } else y = titleBottom;
    y += 12;
    text("Included at no charge: revisions, format conversion and rush delivery", M, y, {
      color: "#15803D",
    });
    y += 28;
    stitch(y);
    y += 16;
    text("Total", 350, y + 3, { font: F.strong, size: 11, color: INK });
    right(total, y, { font: F.display, size: 17, color: INK });
    y += 52;

    // ── How to pay, or proof of payment
    if (paid) {
      doc.roundedRect(M, y, R - M, 62, 8).fill(TONE.paid.bg);
      text("Payment received. Thank you.", M + 18, y + 15, {
        font: F.strong,
        size: 11,
        color: TONE.paid.color,
      });
      text(
        [
          data.payment?.label,
          data.payment?.reference && `Reference ${data.payment.reference}`,
          date(data.paidAt),
        ]
          .filter(Boolean)
          .join("   ·   "),
        M + 18,
        y + 35,
        { width: R - M - 36, height: 14, ellipsis: true }
      );
    } else if (data.status === "pending" || data.status === "failed") {
      text("How to pay", M, y, { font: F.display, size: 14, color: INK });
      y += 26;
      if (data.payUrl) {
        const label = data.acceptsPayPal ? `Pay ${total} with PayPal` : "Open invoice and pay";
        doc.font(F.strong).fontSize(11);
        const bw = doc.widthOfString(label) + 40;
        doc.roundedRect(M, y, bw, 36, 7).fill(BLUE);
        text(label, M + 20, y + 11, { font: F.strong, size: 11, color: "#FFFFFF" });
        doc.link(M, y, bw, 36, data.payUrl);
        text("Opens your invoice. Sign in to pay.", M + bw + 16, y + 12, { color: MUTED });
        y += 54;
      }
      if (data.manualDetails) {
        text("Or send a transfer", M, y, { font: F.strong, color: INK });
        doc
          .font(F.text)
          .fontSize(9.5)
          .fillColor(TEXT)
          .text(data.manualDetails, M, y + 17, {
            width: R - M,
            height: Math.max(20, H - 130 - y),
            lineGap: 3,
            ellipsis: true,
          });
        y = doc.y + 8;
        text(`Use ${data.invoiceNumber} as the payment reference.`, M, y, { font: F.strong });
      }
    }

    // ── Footer
    stitch(H - 74, THREAD);
    text(`Questions? ${data.companyEmail}  or  WhatsApp ${SITE_INFO.phone}`, M, H - 58, {
      color: MUTED,
    });
    right(data.companyWebsite, H - 58, { color: MUTED });

    doc.end();
  });
}

/**
 * The one look every email shares, and the small parts the emails are built from.
 *
 * Tables and inline styles on purpose: Outlook ignores flexbox, Gmail ignores
 * grid, and several apps drop <style> blocks, so a layout that relies on any of
 * them falls apart in the inbox.
 *
 * Everything a person typed (names, notes, design titles) must go through
 * `esc`. The parts below escape their own text; only `html` arguments do not.
 */

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://www.genxdigitizing.com";

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif";

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** "$22.50", never "$22.5". */
export function money(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(
    Number(amount) || 0
  );
}

export function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] || "there";
}

export function hello(name: string | null | undefined): string {
  return p(`Hi ${esc(firstName(name))},`);
}

export function p(html: string): string {
  return `<p style="margin:0 0 16px;">${html}</p>`;
}

export function small(html: string): string {
  return `<p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#64748B;">${html}</p>`;
}

/** Label and value rows. Values are escaped; rows without a value are left out. */
export function details(rows: [string, string | number | null | undefined][]): string {
  const cells = rows
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(
      ([label, value]) =>
        `<tr><td style="padding:9px 12px 9px 0;border-bottom:1px solid #E2E8F0;font-size:14px;color:#64748B;vertical-align:top;">${esc(label)}</td>` +
        `<td align="right" style="padding:9px 0;border-bottom:1px solid #E2E8F0;font-size:14px;font-weight:600;color:#0F172A;vertical-align:top;">${esc(value)}</td></tr>`
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid #E2E8F0;">${cells}</table>`;
}

/** What someone wrote, kept apart from our own words. Line breaks survive. */
export function quote(text: string): string {
  return `<div style="margin:0 0 20px;padding:12px 16px;border-left:3px solid #CBD5E1;background:#F8FAFC;">${esc(text).replace(/\r?\n/g, "<br/>")}</div>`;
}

export function list(items: string[], tag: "ul" | "ol" = "ul"): string {
  return `<${tag} style="margin:0 0 20px;padding-left:22px;">${items.map((i) => `<li style="margin:0 0 6px;">${esc(i)}</li>`).join("")}</${tag}>`;
}

export function button(href: string, label: string): string {
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr>` +
    `<td bgcolor="#2563EB" style="border-radius:8px;"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;">${esc(label)}</a></td>` +
    `</tr></table>`
  );
}

/**
 * `preview` is the line an inbox shows after the subject. Emails the site writes
 * pass it and get the title as a heading; a person's own message does not.
 */
export function baseLayout(content: string, title: string, preview?: string): string {
  const link = (href: string, label: string) =>
    `<a href="${esc(href)}" style="color:#475569;text-decoration:underline;">${label}</a>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="color-scheme" content="light"/>
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#FFFFFF;">
${preview ? `<div style="display:none;max-height:0;overflow:hidden;">${esc(preview)}${"&#8199;&#847; ".repeat(60)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;text-align:left;font-family:${FONT};">
<tr><td style="padding:0 0 20px;"><a href="${esc(APP_URL)}"><img src="${esc(APP_URL)}/images/black_logo.png" alt="GenX Digitizing" width="88" height="45" style="display:block;border:0;width:88px;height:45px;"/></a></td></tr>
<tr><td style="font-size:15px;line-height:1.65;color:#1E293B;">${preview ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:#0F172A;">${esc(title)}</h1>` : ""}${content}</td></tr>
<tr><td style="padding:24px 0 0;"><div style="border-top:1px solid #E2E8F0;padding-top:16px;font-size:12px;line-height:1.7;color:#64748B;">
GenX Digitizing. Questions? Reply to this email.<br/>
${link(`${APP_URL}/client`, "Your account")} &nbsp; ${link(`${APP_URL}/pricing`, "Prices")} &nbsp; ${link(`${APP_URL}/terms-and-conditions`, "Terms")}
</div></td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

/** The plain-text copy of an email. Links keep their address. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|title)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<div style="display:none[\s\S]*?<\/div>/gi, "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
      const text = label.replace(/<[^>]+>/g, "").trim();
      return text && !href.startsWith("mailto:") ? `${text} (${href})` : text;
    })
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/td>\s*<td/gi, "</td>: <td")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|ul|h[1-6])>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

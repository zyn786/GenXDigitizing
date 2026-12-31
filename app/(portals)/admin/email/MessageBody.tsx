"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { looksLikeHtml, splitQuoted } from "@/lib/email-text";

export interface FullBody {
  body?: string | null;
  body_html?: string | null;
  body_text?: string | null;
}

const BASE = `<!DOCTYPE html><base target="_blank"><style>html,body{height:auto!important}body{display:flow-root;margin:0;font:14px/1.65 Inter,Arial,sans-serif;color:#050816;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>`;
const QUOTES = ".gmail_quote, #divRplyFwdMsg, blockquote";

/** Clean the HTML, and also give it without the earlier messages it repeats. */
function prepare(html: string): { full: string; short: string | null } {
  const full = DOMPurify.sanitize(html, {
    WHOLE_DOCUMENT: true,
    FORBID_TAGS: ["form", "input", "button", "textarea", "select"],
  });
  const doc = new DOMParser().parseFromString(full, "text/html");
  const quotes = doc.querySelectorAll(QUOTES);
  if (quotes.length === 0) return { full, short: null };
  quotes.forEach((el) => {
    const before = el.previousElementSibling;
    if (before && /wrote:\s*$/.test(before.textContent ?? "")) before.remove();
    el.remove();
  });
  const left = (doc.body.textContent ?? "").trim() || doc.querySelector("img");
  return { full, short: left ? doc.documentElement.outerHTML : null };
}

/**
 * HTML mail in its own frame. Its styles cannot reach the admin page, and
 * scripts do not run.
 */
function HtmlFrame({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const [height, setHeight] = useState(80);
  useEffect(() => () => observer.current?.disconnect(), []);

  function fit() {
    const body = ref.current?.contentDocument?.body;
    if (!body) return;
    const measure = () => {
      const page = body.ownerDocument.documentElement;
      const below = parseFloat(getComputedStyle(body).marginBottom) || 0;
      // Room for the scrollbar of an email wider than the page.
      const bar = page.scrollWidth > page.clientWidth ? 18 : 0;
      const bottom = body.getBoundingClientRect().bottom + page.scrollTop;
      setHeight(Math.max(24, Math.ceil(bottom + below + bar)));
    };
    observer.current?.disconnect();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(body);
    measure();
  }

  return (
    <iframe
      ref={ref}
      title="Email message"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={BASE + html}
      onLoad={fit}
      style={{ height }}
      className="block w-full border-0"
    />
  );
}

export function MessageBody({ body }: { body: FullBody }) {
  const [all, setAll] = useState(false);
  const html = body.body_html || (looksLikeHtml(body.body) ? body.body : null);
  const text = html ? "" : body.body_text || body.body || "";
  const mail = useMemo(() => (html ? prepare(html) : null), [html]);
  const plain = useMemo(() => splitQuoted(text), [text]);

  if (!mail && !text.trim()) {
    return <p className="text-sm text-[var(--txt2)]">This email has no text.</p>;
  }
  const more = mail ? mail.short !== null : Boolean(plain.quoted);
  return (
    <>
      {mail ? (
        <HtmlFrame html={all || !mail.short ? mail.full : mail.short} />
      ) : (
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--txt)]">
          {all ? text : plain.text}
        </p>
      )}
      {more && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-2 min-h-[32px] text-[13px] font-semibold text-[#1D4ED8]"
        >
          {all ? "Hide earlier messages" : "Show earlier messages"}
        </button>
      )}
    </>
  );
}

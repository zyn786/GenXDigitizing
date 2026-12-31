// @ts-nocheck
"use client";

import { useEffect, useState } from "react";
import { Download, FileText, Loader2, Paperclip, X } from "lucide-react";

var cTxt = "var(--txt)";
var cTxt2 = "var(--txt2)";
var cTxt3 = "var(--txt3)";
var cSurf = "var(--surface)";
var cBord = "var(--border)";
var cBord2 = "var(--border2)";
var cElev = "var(--elevated)";

/* ── color palette ──────────────────────────────────── */
var CLR = {
  blue: { bg: "rgba(59,130,246,0.1)", icon: "#3B82F6", text: "#1D4ED8" },
  green: { bg: "rgba(16,185,129,0.1)", icon: "#10B981", text: "#047857" },
  purple: { bg: "rgba(59,130,246,0.1)", icon: "#3B82F6", text: "#1D4ED8" },
  orange: { bg: "rgba(249,115,22,0.1)", icon: "#F97316", text: "#C2410C" },
  red: { bg: "rgba(239,68,68,0.1)", icon: "#EF4444", text: "#B91C1C" },
  amber: { bg: "rgba(245,158,11,0.12)", icon: "#F59E0B", text: "#B45309" },
};

export function fmtSize(bytes: number) {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}

/**
 * Attachments are stored two ways:
 *  - inbound: JSON metadata from Resend (id + filename + size)
 *  - sent: JSON written at send time (filename + storage path + size)
 * Older sent rows may hold a plain comma-separated list — handle both.
 */
export function parseAttachments(
  raw?: string
): Array<{ filename: string; size?: number; id?: string; path?: string }> {
  if (!raw) return [];
  var text = String(raw).trim();
  if (text.charAt(0) === "[") {
    try {
      var parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      /* fall through */
    }
  }
  return text
    .split(",")
    .map(function (n) {
      return { filename: n.trim() };
    })
    .filter(function (a) {
      return a.filename;
    });
}

/**
 * Is this attachment something a browser can render inline?
 *
 * Prefers the stored content_type — Resend gives one for every inbound file —
 * and falls back to the extension, because older sent rows carry only a
 * filename. SVG is deliberately excluded: it can carry script.
 */
function isImageAttachment(f: any): boolean {
  var name = String((f && f.filename) || "").toLowerCase();
  if (/\.svg$/.test(name)) return false;
  if (f && typeof f.content_type === "string" && f.content_type.indexOf("image/") === 0) {
    return f.content_type !== "image/svg+xml";
  }
  return /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif)$/.test(name);
}

/** PDFs get an inline first-page preview — see PdfThumb. */
function isPdfAttachment(f: any): boolean {
  if (f && typeof f.content_type === "string" && f.content_type === "application/pdf") {
    return true;
  }
  return /\.pdf$/.test(String((f && f.filename) || "").toLowerCase());
}

/** Add a query param without caring whether the URL already has one. */
function withParam(url: string, param: string): string {
  return url + (url.indexOf("?") === -1 ? "?" : "&") + param;
}

/**
 * Image attachment card. Clicking the thumbnail opens the in-page preview;
 * the caption's download button always saves the original file.
 */
function AttachThumb({
  src,
  href,
  filename,
  size,
  onOpen,
}: {
  src: string;
  href: string;
  filename: string;
  size?: number;
  onOpen?: () => void;
}) {
  var previewArea = (
    <img
      src={src}
      alt={filename}
      loading="lazy"
      style={{
        display: "block",
        width: "100%",
        height: 132,
        objectFit: "cover",
        background: "#0b1220",
      }}
    />
  );

  return (
    <div
      style={{
        display: "block",
        width: 190,
        border: "1px solid " + cBord2,
        borderRadius: 10,
        overflow: "hidden",
        background: "var(--surface)",
      }}
    >
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          title={"Preview " + filename}
          style={{
            display: "block",
            width: "100%",
            padding: 0,
            border: "none",
            background: "none",
            cursor: "zoom-in",
          }}
        >
          {previewArea}
        </button>
      ) : (
        <a
          href={withParam(href, "inline=1")}
          target="_blank"
          rel="noopener noreferrer"
          title={"Open " + filename}
        >
          {previewArea}
        </a>
      )}
      <span
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 9px",
          fontSize: 12,
          fontWeight: 600,
          color: cTxt2,
        }}
      >
        <Paperclip size={11} style={{ flexShrink: 0 }} />
        <span
          title={filename}
          style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        >
          {filename}
        </span>
        {size ? (
          <span style={{ color: cTxt3, fontWeight: 400, marginLeft: "auto", flexShrink: 0 }}>
            {fmtSize(size)}
          </span>
        ) : null}
        <a
          href={withParam(href, "download=1")}
          title={"Download " + filename}
          style={{
            display: "inline-flex",
            color: cTxt2,
            flexShrink: 0,
            marginLeft: size ? 2 : "auto",
          }}
        >
          <Download size={12} />
        </a>
      </span>
    </div>
  );
}

/**
 * Fetch a PDF same-origin and hand the bytes back as a blob URL. Blob
 * documents carry no response headers, so they sidestep both the site's
 * `object-src` CSP and the API's `X-Frame-Options` — the browser's own PDF
 * viewer can then render them. Revoked on unmount.
 */
function usePdfBlobUrl(src: string) {
  var [blobUrl, setBlobUrl] = useState<string | null>(null);
  var [failed, setFailed] = useState(false);

  useEffect(
    function () {
      // Mobile browsers usually have no inline PDF viewer; skip the fetch and
      // show the "tap to open" state rather than a blank frame.
      if (typeof navigator !== "undefined" && (navigator as any).pdfViewerEnabled === false) {
        setFailed(true);
        return;
      }

      var cancelled = false;
      var created: string | null = null;

      fetch(src, { credentials: "same-origin" })
        .then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.blob();
        })
        .then(function (blob) {
          if (cancelled) return;
          // Some uploads stored application/octet-stream; the viewer needs
          // the real type before it will render.
          var typed =
            blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
          created = URL.createObjectURL(typed);
          setBlobUrl(created);
        })
        .catch(function () {
          if (!cancelled) setFailed(true);
        });

      return function () {
        cancelled = true;
        if (created) URL.revokeObjectURL(created);
      };
    },
    [src]
  );

  return { blobUrl: blobUrl, failed: failed };
}

/** Shared rendered frame for the card thumbnail and the full-size preview. */
function PdfFrame({
  src,
  filename,
  height,
  toolbar,
}: {
  src: string;
  filename: string;
  height: number | string;
  /** Full viewer controls in the enlarged preview; none in the card. */
  toolbar?: boolean;
}) {
  var pdf = usePdfBlobUrl(src);

  if (pdf.blobUrl) {
    const fragment = toolbar
      ? "#view=FitH&navpanes=0"
      : "#toolbar=0&navpanes=0&scrollbar=0&view=FitH";
    return (
      <iframe
        src={pdf.blobUrl + fragment}
        title={filename}
        style={{ display: "block", width: "100%", height: height, border: "none" }}
      />
    );
  }

  return (
    <span
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        height: height,
        padding: "0 10px",
        textAlign: "center",
        color: cTxt3,
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      <FileText size={22} />
      {pdf.failed ? "Preview not available" : "Loading preview…"}
    </span>
  );
}

/**
 * PDF attachment card: first page rendered like a sheet of paper, with a PDF
 * badge, hover affordance and a download action in the footer.
 */
function PdfThumb({
  href,
  filename,
  size,
  onOpen,
}: {
  href: string;
  filename: string;
  size?: number;
  onOpen?: () => void;
}) {
  return (
    <div
      style={{
        display: "block",
        width: 196,
        border: "1px solid " + cBord2,
        borderRadius: 12,
        overflow: "hidden",
        background: "var(--surface)",
        boxShadow: "0 1px 3px rgba(15,23,42,0.08)",
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        title={onOpen ? "Preview " + filename : filename}
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          height: 268,
          padding: 8,
          border: "none",
          background: "#e2e8f0",
          cursor: onOpen ? "zoom-in" : "default",
        }}
      >
        <span
          style={{
            display: "block",
            height: "100%",
            overflow: "hidden",
            borderRadius: 5,
            background: "#fff",
            boxShadow: "0 2px 8px rgba(15,23,42,0.18)",
          }}
        >
          <PdfFrame src={withParam(href, "inline=1")} filename={filename} height="100%" />
        </span>
        <span
          style={{
            position: "absolute",
            top: 13,
            left: 13,
            padding: "2px 6px",
            borderRadius: 4,
            background: "#DC2626",
            color: "#fff",
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: "0.04em",
            boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
          }}
        >
          PDF
        </span>
        {onOpen ? (
          <span
            style={{
              position: "absolute",
              bottom: 14,
              right: 14,
              padding: "3px 8px",
              borderRadius: 999,
              background: "rgba(15,23,42,0.72)",
              color: "#fff",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            Open
          </span>
        ) : null}
      </button>
      <span
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "7px 10px",
          fontSize: 12,
          fontWeight: 600,
          color: cTxt2,
        }}
      >
        <FileText size={11} style={{ flexShrink: 0 }} />
        <span
          title={filename}
          style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        >
          {filename}
        </span>
        {size ? (
          <span style={{ color: cTxt3, fontWeight: 400, marginLeft: "auto", flexShrink: 0 }}>
            {fmtSize(size)}
          </span>
        ) : null}
        <a
          href={withParam(href, "download=1")}
          title={"Download " + filename}
          style={{
            display: "inline-flex",
            color: cTxt2,
            flexShrink: 0,
            marginLeft: size ? 2 : "auto",
          }}
        >
          <Download size={12} />
        </a>
      </span>
    </div>
  );
}

/**
 * Full-size in-page preview. Overlay stays inside the message pane so the
 * user never leaves the email page; Download saves the original.
 */
function PreviewModal({
  item,
  onClose,
}: {
  item: { href: string; filename: string; size?: number; kind: "image" | "pdf" };
  onClose: () => void;
}) {
  useEffect(
    function () {
      function onKey(e: KeyboardEvent) {
        if (e.key === "Escape") onClose();
      }
      window.addEventListener("keydown", onKey);
      return function () {
        window.removeEventListener("keydown", onKey);
      };
    },
    [onClose]
  );

  return (
    <div
      onClick={function (e) {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "rgba(2,6,23,0.78)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: item.kind === "pdf" ? "min(980px, 96vw)" : "auto",
          maxWidth: "96vw",
          maxHeight: "92vh",
          borderRadius: 14,
          overflow: "hidden",
          background: "var(--surface)",
          border: "1px solid " + cBord2,
          boxShadow: "0 24px 64px rgba(0,0,0,0.45)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 16px",
            borderBottom: "1px solid " + cBord,
          }}
        >
          {item.kind === "pdf" ? (
            <span
              style={{
                padding: "2px 6px",
                borderRadius: 4,
                background: "#DC2626",
                color: "#fff",
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: "0.04em",
                flexShrink: 0,
              }}
            >
              PDF
            </span>
          ) : (
            <Paperclip size={14} style={{ color: cTxt2, flexShrink: 0 }} />
          )}
          <span
            title={item.filename}
            style={{
              flex: 1,
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontSize: 12,
              fontWeight: 700,
              color: cTxt,
            }}
          >
            {item.filename}
          </span>
          {item.size ? (
            <span style={{ fontSize: 12, color: cTxt3, flexShrink: 0 }}>{fmtSize(item.size)}</span>
          ) : null}
          <a
            href={withParam(item.href, "download=1")}
            title={"Download " + item.filename}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "5px 9px",
              borderRadius: 7,
              border: "1px solid " + cBord2,
              color: cTxt2,
              fontSize: 12,
              fontWeight: 700,
              textDecoration: "none",
              flexShrink: 0,
            }}
          >
            <Download size={12} /> Download
          </a>
          <button
            type="button"
            onClick={onClose}
            title="Close preview"
            aria-label="Close preview"
            style={{
              display: "inline-flex",
              padding: 5,
              border: "none",
              borderRadius: 7,
              background: "transparent",
              color: cTxt2,
              cursor: "pointer",
            }}
          >
            <X size={15} />
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "auto",
            background: item.kind === "pdf" ? "#e2e8f0" : "#0b1220",
            padding: item.kind === "pdf" ? 16 : 0,
          }}
        >
          {item.kind === "image" ? (
            <img
              src={item.href}
              alt={item.filename}
              style={{ display: "block", maxWidth: "100%", maxHeight: "78vh" }}
            />
          ) : (
            <div
              style={{
                width: "100%",
                overflow: "hidden",
                borderRadius: 6,
                background: "#fff",
                boxShadow: "0 6px 24px rgba(15,23,42,0.22)",
              }}
            >
              <PdfFrame
                src={withParam(item.href, "inline=1")}
                filename={item.filename}
                height="74vh"
                toolbar
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A file staged for sending — uploading, ready, or failed. Images show a
 * thumbnail once the upload has produced a storage path; everything else stays
 * a compact chip. Used by both the compose form and the inline reply box.
 */
export function PendingAttachChip({ a, onRemove }: { a: any; onRemove: () => void }) {
  var removeBtn = (
    <button
      type="button"
      onClick={onRemove}
      title="Remove"
      style={{
        background: "none",
        border: "none",
        cursor: "pointer",
        color: cTxt3,
        padding: "0 2px",
        display: "flex",
      }}
    >
      <X size={12} />
    </button>
  );

  if (a.status === "ready" && a.path && isImageAttachment(a)) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start" }}>
        <AttachThumb
          src={"/api/admin/email/attachment?path=" + encodeURIComponent(a.path)}
          filename={a.filename}
          size={a.size}
          href={"/api/admin/email/attachment?path=" + encodeURIComponent(a.path)}
        />
        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: cTxt3 }}>
          Ready to send {removeBtn}
        </span>
      </div>
    );
  }

  if (a.status === "ready" && a.path && isPdfAttachment(a)) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start" }}>
        <PdfThumb
          href={"/api/admin/email/attachment?path=" + encodeURIComponent(a.path)}
          filename={a.filename}
          size={a.size}
        />
        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: cTxt3 }}>
          Ready to send {removeBtn}
        </span>
      </div>
    );
  }

  var tint = a.status === "error" ? CLR.red : a.status === "uploading" ? CLR.amber : CLR.blue;
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 10px",
        background: tint.bg,
        borderRadius: 8,
        border: "1px solid " + tint.icon + "33",
        fontSize: 12,
        color: tint.text,
        fontWeight: 600,
      }}
    >
      {a.status === "uploading" ? (
        <Loader2 size={11} className="animate-spin" />
      ) : (
        <Paperclip size={11} />
      )}
      {a.filename}
      <span style={{ color: cTxt3, fontWeight: 400 }}>({fmtSize(a.size)})</span>
      {a.status === "error" && <span style={{ fontWeight: 700 }}>{a.error}</span>}
      {removeBtn}
    </div>
  );
}

export function AttachmentChips({ message }: { message: any }) {
  var files = parseAttachments(message.attachments_meta);
  var [preview, setPreview] = useState<null | {
    href: string;
    filename: string;
    size?: number;
    kind: "image" | "pdf";
  }>(null);
  if (files.length === 0) return null;

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {files.map(function (f, i) {
          var href = null;
          if (message.direction === "in" && message.resend_id && f.id) {
            href =
              "/api/admin/email/attachment?email=" +
              encodeURIComponent(message.resend_id) +
              "&id=" +
              encodeURIComponent(f.id);
          } else if (f.path) {
            href = "/api/admin/email/attachment?path=" + encodeURIComponent(f.path);
          }

          // Images and PDFs preview inline. Only when we can actually resolve
          // the bytes — legacy sent rows store a bare filename with no storage
          // path, and there is nothing to point the preview at.
          if (href && isImageAttachment(f)) {
            return (
              <AttachThumb
                key={i}
                src={href}
                filename={f.filename}
                size={f.size}
                href={href}
                onOpen={function () {
                  setPreview({ href: href!, filename: f.filename, size: f.size, kind: "image" });
                }}
              />
            );
          }

          if (href && isPdfAttachment(f)) {
            return (
              <PdfThumb
                key={i}
                href={href}
                filename={f.filename}
                size={f.size}
                onOpen={function () {
                  setPreview({ href: href!, filename: f.filename, size: f.size, kind: "pdf" });
                }}
              />
            );
          }

          // Everything else (DST, EMB, PES, …) is a download chip. download=1
          // forces an attachment disposition rather than leaving it to the
          // browser's guess at the stored MIME type.
          var downloadHref = href ? withParam(href, "download=1") : null;

          var inner = (
            <>
              <Paperclip size={12} />
              <span
                style={{
                  maxWidth: 220,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {f.filename}
              </span>
              {f.size ? (
                <span style={{ color: cTxt3, fontWeight: 400 }}>{fmtSize(f.size)}</span>
              ) : null}
              {downloadHref ? <Download size={12} style={{ opacity: 0.7 }} /> : null}
            </>
          );
          var style: React.CSSProperties = {
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "7px 11px",
            background: CLR.blue.bg,
            borderRadius: 8,
            border: "1px solid rgba(59,130,246,0.2)",
            fontSize: 12,
            color: CLR.blue.text,
            fontWeight: 600,
            textDecoration: "none",
          };
          return downloadHref ? (
            <a key={i} href={downloadHref} title={"Download " + f.filename} style={style}>
              {inner}
            </a>
          ) : (
            <span key={i} style={style}>
              {inner}
            </span>
          );
        })}
      </div>
      {preview ? (
        <PreviewModal
          item={preview}
          onClose={function () {
            setPreview(null);
          }}
        />
      ) : null}
    </>
  );
}

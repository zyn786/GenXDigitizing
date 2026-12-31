// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download, FileText, Trash2, Upload, X } from "lucide-react";
import { Panel, StatusPill } from "@/components/portals/Dash";
import { BTN, BTN_PRIMARY, Tag } from "@/components/portals/ListTools";
import { OrderMessages } from "@/components/portals/OrderMessages";
import { CUSTOMER_CHANGE, type OrderMessage } from "@/lib/order-messages";
import { orderBrief, placementText } from "@/lib/order-brief";
import { PdfPreviewFrame, previewKind, saveFile } from "@/components/file-preview";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatFileSize,
  formatStitchCount,
  STATUS_LABEL,
  clientName,
  TURNAROUND_OPTIONS,
  hoursUntilDeadline,
  cn,
  sizeText,
} from "@/lib/utils";

const STATUSES = [
  "submitted",
  "assigned",
  "in_progress",
  "review",
  "approved",
  "delivered",
  "revision",
  "refunded",
  "cancelled",
];

const SELECT =
  "mt-1 block min-h-[44px] w-full cursor-pointer rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-3 text-sm font-normal text-[var(--txt)]";

function Facts({ rows, className }: { rows: any[]; className?: string }) {
  return (
    <dl
      className={cn("divide-y divide-[var(--border)] border-t border-[var(--border)]", className)}
    >
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 px-4 py-2.5 text-sm sm:px-5">
          <dt className="flex-shrink-0 text-[var(--txt2)]">{label}</dt>
          <dd className="min-w-0 break-words text-right font-medium text-[var(--txt)]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function FileCard({
  file,
  onPreview,
  onDelete,
}: {
  file: any;
  onPreview?: (url: string, filename: string, kind: "image" | "pdf") => void;
  onDelete?: (id: string) => void;
}) {
  const isArtwork = file.file_type === "artwork";
  const url = file.signed_url || file.file_url;
  // Designer uploads often include a JPG and a PDF next to the stitch files;
  // those preview like artwork. DST/EMB/PES stay download-only.
  const kind = previewKind(file.file_name);
  return (
    <div
      className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl p-3"
      style={{ background: "var(--elevated)", border: "1px solid var(--border)" }}
    >
      <div className="flex min-w-0 flex-1 basis-[240px] items-center gap-3">
        {kind === "image" ? (
          <button
            type="button"
            title={"Preview " + file.file_name}
            className="relative h-16 w-16 flex-shrink-0 cursor-pointer overflow-hidden rounded-lg"
            style={{ background: "var(--elevated2)", padding: 0, border: "none" }}
            onClick={() => onPreview?.(url, file.file_name, "image")}
          >
            <img
              src={url}
              alt={file.file_name}
              className="h-full w-full object-contain"
              loading="lazy"
              onError={(e: any) => {
                e.target.style.display = "none";
              }}
            />
          </button>
        ) : (
          <span className="flex-shrink-0" style={{ color: "var(--txt2)" }}>
            <FileText size={14} />
          </span>
        )}
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium" style={{ color: "var(--txt)" }}>
            {file.file_name}
          </div>
          <div className="mt-0.5 text-[12px]" style={{ color: "var(--txt2)" }}>
            {isArtwork && <span className="mr-2">Artwork</span>}
            {file.format && <span className="mr-2">{file.format}</span>}
            {file.stitch_count && (
              <span className="mr-2">{formatStitchCount(file.stitch_count)} stitches</span>
            )}
            {file.file_size_kb && <span className="mr-2">{formatFileSize(file.file_size_kb)}</span>}
            {file.version > 1 && <span className="mr-2">v{file.version}</span>}
            {file.created_at && <span>{formatDate(file.created_at)}</span>}
          </div>
        </div>
      </div>
      <div className="flex flex-shrink-0 gap-1.5">
        <button type="button" onClick={() => saveFile(url, file.file_name)} className={BTN}>
          Download
        </button>
        {kind && (
          <button
            type="button"
            onClick={() => onPreview?.(url, file.file_name, kind)}
            className={BTN}
          >
            View
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(file.id)}
            aria-label={`Delete ${file.file_name}`}
            className={`${BTN} text-[#B91C1C]`}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

/** The customer's artwork, big enough to recognise. */
function Artwork({
  file,
  onPreview,
  onDelete,
}: {
  file: any;
  onPreview: (url: string, filename: string, kind: "image" | "pdf") => void;
  onDelete: (id: string) => void;
}) {
  const url = file.signed_url || file.file_url;
  const kind = previewKind(file.file_name);
  const details = [formatFileSize(file.file_size_kb || 0), formatDate(file.created_at)];
  return (
    <div>
      {/* Mid grey, so white artwork shows up as well as black. */}
      {kind ? (
        <button
          type="button"
          onClick={() => onPreview(url, file.file_name, kind)}
          aria-label={`View ${file.file_name}`}
          className="flex h-[170px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border-0 bg-[#9CA3AF] p-3"
        >
          {kind === "image" ? (
            <img src={url} alt="" className="h-full w-full object-contain" loading="lazy" />
          ) : (
            <FileText size={36} className="text-white" aria-hidden="true" />
          )}
        </button>
      ) : (
        <div className="flex h-[90px] items-center justify-center rounded-lg bg-[var(--elevated)] text-[var(--txt2)]">
          <FileText size={30} aria-hidden="true" />
        </div>
      )}
      <p className="mt-2 break-all text-[13px] font-medium text-[var(--txt)]">{file.file_name}</p>
      <p className="mt-0.5 text-[12.5px] text-[var(--txt2)]">
        {(file.file_size_kb ? details : details.slice(1)).join(", ")}
      </p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => saveFile(url, file.file_name)} className={BTN}>
          <Download size={14} aria-hidden="true" /> Download
        </button>
        <button
          type="button"
          onClick={() => onDelete(file.id)}
          aria-label={`Delete ${file.file_name}`}
          className={`${BTN} text-[#B91C1C]`}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function buildTimeline(order: any) {
  const events: { label: string; date: string | null; detail?: string }[] = [
    { label: "Order submitted", date: order.created_at },
    {
      label: "Assigned",
      date: order.assigned_at,
      detail: order.designers?.users?.full_name,
    },
    { label: "In progress", date: order.in_progress_at },
    { label: "QA Review", date: order.completed_at },
    { label: "Delivered", date: order.delivered_at },
  ];
  if (order.status === "revision") {
    events.splice(4, 0, { label: "Revision requested", date: order.updated_at });
  }
  return events.filter((e) => e.date);
}

// ── Main ───────────────────────────────────────────────────────

export function AdminOrderDetail({
  order,
  designers,
  editLogs,
  messages,
}: {
  order: any;
  designers: any[];
  editLogs: any[];
  messages: OrderMessage[] | null;
}) {
  const router = useRouter();
  const [, startTx] = useTransition();

  const [statusLoading, setStatusLoading] = useState(false);
  const [designerLoading, setDesignerLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutUrlInput, setCheckoutUrlInput] = useState("");
  const [qaRevisionOpen, setQaRevisionOpen] = useState(false);
  const [qaRevisionNotes, setQaRevisionNotes] = useState("");
  const [qaSaving, setQaSaving] = useState(false);
  const [previewFile, setPreviewFile] = useState<{
    url: string;
    name: string;
    kind: "image" | "pdf";
  } | null>(null);
  const openPreview = (url: string, name: string, kind: "image" | "pdf") =>
    setPreviewFile({ url, name, kind });
  const [fileDeleting, setFileDeleting] = useState<string | null>(null);
  const [reuploading, setReuploading] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);

  /**
   * Save every output file. Browsers only allow multiple downloads from a
   * single gesture if they are spaced out — one fetch at a time, with a short
   * gap so Chrome does not drop the later files.
   */
  async function downloadAllOutputs(files: any[]) {
    if (!files.length || downloadingAll) return;
    setDownloadingAll(true);
    try {
      for (const f of files) {
        await saveFile(f.signed_url || f.file_url, f.file_name);
        await new Promise((r) => setTimeout(r, 350));
      }
    } finally {
      setDownloadingAll(false);
    }
  }

  async function handleDeleteFile(fileId: string, confirmed = false) {
    if (!confirmed && !confirm("Delete this file? This cannot be undone.")) return;
    setFileDeleting(fileId);
    try {
      const res = await fetch(`/api/admin/files/${fileId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("File deleted");
      router.refresh();
    } catch {
      toast.error("Failed to delete file");
    } finally {
      setFileDeleting(null);
    }
  }

  async function handleReupload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files?.length) return;
    setReuploading(true);
    try {
      const fd = new FormData();
      fd.append("orderId", order.id);
      for (let i = 0; i < files.length; i++) {
        fd.append("files", files[i]);
        fd.append("formats", files[i].name.split(".").pop()?.toUpperCase() || "DST");
      }
      const res = await fetch("/api/upload/output", { method: "POST", body: fd });
      if (!res.ok) throw new Error("Upload failed");
      toast.success(`${files.length} file(s) uploaded`);
      router.refresh();
    } catch {
      toast.error("Re-upload failed");
    } finally {
      setReuploading(false);
    }
  }

  const t = TURNAROUND_OPTIONS[order.turnaround] ?? TURNAROUND_OPTIONS.standard;
  const client = order.clients;
  const clientUser = client?.users;
  const invoice = Array.isArray(order.invoices) ? order.invoices[0] : order.invoices;
  const artworkFiles = (order.order_files ?? []).filter((f: any) => f.file_type === "artwork");
  const outputFiles = (order.order_files ?? []).filter((f: any) => f.file_type === "output");
  const timeline = buildTimeline(order);
  const activeStatuses = ["submitted", "assigned", "in_progress", "review", "approved", "revision"];
  const slaH = hoursUntilDeadline(order.sla_deadline);
  const hasCheckoutUrl = invoice?.payoneer_checkout_url;

  async function updateStatus(newStatus: string) {
    setStatusLoading(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }
      toast.success(`Status → ${STATUS_LABEL[newStatus] ?? newStatus}`);
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    } finally {
      setStatusLoading(false);
    }
  }

  async function assignDesigner(designerId: string) {
    setDesignerLoading(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designer_id: designerId || null,
          status: designerId ? "assigned" : "submitted",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }
      toast.success(designerId ? "Designer assigned" : "Designer unassigned");
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    } finally {
      setDesignerLoading(false);
    }
  }

  async function requestRevision() {
    if (!qaRevisionNotes.trim()) {
      toast.error("Enter revision notes for the designer");
      return;
    }
    setQaSaving(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "revision", admin_notes: qaRevisionNotes.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }
      toast.success("Revision sent to designer");
      setQaRevisionOpen(false);
      setQaRevisionNotes("");
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    } finally {
      setQaSaving(false);
    }
  }

  async function saveCheckoutLink() {
    if (!invoice) return;
    if (!checkoutUrlInput.trim().startsWith("http")) {
      toast.error("Enter a valid URL starting with http");
      return;
    }
    setCheckoutLoading(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkout_url: checkoutUrlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }
      toast.success("Payment link saved — client notified");
      setCheckoutModalOpen(false);
      setCheckoutUrlInput("");
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    } finally {
      setCheckoutLoading(false);
    }
  }

  function downloadPDF() {
    if (!invoice) return;
    window.open(`/api/invoices/${invoice.id}/pdf`, "_blank");
  }

  async function markReviewed(logId: string) {
    try {
      const res = await fetch(`/api/orders/${order.id}/edit-log`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ log_id: logId, reviewed: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }
      toast.success("Marked as reviewed");
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    }
  }

  async function assignRevision() {
    if (
      !confirm(
        "Assign this revision to the designer? They will be notified to start working on the changes."
      )
    )
      return;
    setDesignerLoading(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/assign-revision`, { method: "POST" });
      if (!res.ok) throw new Error();
      toast.success("Revision assigned to designer");
      router.refresh();
    } catch {
      toast.error("Failed to assign revision");
    } finally {
      setDesignerLoading(false);
    }
  }

  const brief = orderBrief(order.placement_notes);
  const asked = brief.fields;
  const formats = [order.output_format, ...(order.additional_formats ?? [])].filter(Boolean);
  const same = (a: any, b: any) =>
    String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const facts = [
    ["Design", order.design_name],
    // The order is what we work from. Say so only where the customer wrote something else.
    [
      "Design in the request",
      asked.Design && !same(asked.Design, order.design_name) && asked.Design,
    ],
    ["Placement", placementText(asked.Placement)],
    ["Size", sizeText(order.width_inches, order.height_inches) || asked.Size],
    ["File formats", formats.join(", ")],
    [
      "Formats in the request",
      asked.Format && !formats.some((f) => same(f, asked.Format)) && asked.Format,
    ],
    ...(brief.fileFormats.some((f) => !formats.some((known) => same(known, f.format))) ||
    new Set(brief.fileFormats.map((f) => f.format)).size > 1
      ? brief.fileFormats.map((f) => [f.name, f.format])
      : []),
    ["Colors", order.color_count ?? asked.Colors],
    ["Garment", asked.Garment],
    ["Fabric", asked.Fabric],
    [
      "Service",
      [order.service_tiers?.label, order.service_tiers?.size_desc].filter(Boolean).join(", "),
    ],
    ["Stitches", order.stitch_count ? formatStitchCount(order.stitch_count) : null],
    ["Also quote for", asked["ALSO QUOTE FOR"]],
    ["Upload failed for", asked["UPLOAD FAILED for"]],
    ["Coupon", asked.Coupon],
    ["Reference", asked.Reference],
  ].filter(([, value]) => value);

  const notes = [
    ["Customer notes", brief.text],
    [
      order.admin_notes?.startsWith(CUSTOMER_CHANGE)
        ? "Change the customer asked for"
        : "Your notes",
      order.status === "revision" ? null : order.admin_notes?.replace(CUSTOMER_CHANGE, ""),
    ],
  ].filter(([, value]) => value);

  const late = activeStatuses.includes(order.status) && slaH !== null;
  const nextStep = {
    submitted: ["Assign a designer", "Pick one under Designer and they are told straight away."],
    assigned: ["Waiting for the designer", "They have been told, but have not started yet."],
    in_progress: [
      outputFiles.length ? "The designer is working on it" : "Waiting for the finished files",
      "The designer uploads them, or you can add them below.",
    ],
    review: ["Check the finished files", "Approve them, or tell the designer what to change."],
    approved: [
      "Send it to the customer",
      "The files are approved. The customer cannot see them yet.",
    ],
    revision: [
      "The customer asked for a change",
      order.admin_notes || "Read it, then pass it to the designer.",
    ],
  }[order.status];

  const finishedFiles = (
    <Panel title="Finished files">
      <div className="border-t border-[var(--border)] p-4 sm:px-5">
        {outputFiles.map((f: any) => (
          <FileCard key={f.id} file={f} onPreview={openPreview} onDelete={handleDeleteFile} />
        ))}
        {outputFiles.length === 0 && <p className="pb-3 text-sm text-[var(--txt2)]">None yet</p>}
        <div className="flex flex-wrap gap-2">
          <label className={`${BTN} cursor-pointer`}>
            <Upload size={14} aria-hidden="true" />
            {reuploading ? "Uploading" : "Upload files"}
            <input
              type="file"
              multiple
              className="sr-only"
              onChange={handleReupload}
              disabled={reuploading}
            />
          </label>
          {outputFiles.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => downloadAllOutputs(outputFiles)}
                disabled={downloadingAll}
                className={BTN}
              >
                {downloadingAll ? "Downloading" : "Download all"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (
                    !confirm(
                      `Delete all ${outputFiles.length} finished files? This cannot be undone.`
                    )
                  )
                    return;
                  for (const f of outputFiles) await handleDeleteFile(f.id, true);
                }}
                className={`${BTN} text-[#B91C1C]`}
              >
                Delete all
              </button>
            </>
          )}
        </div>
      </div>
    </Panel>
  );

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-[1100px]">
        <Link href="/admin/orders" className={BTN}>
          <ArrowLeft size={15} aria-hidden="true" /> All orders
        </Link>

        <div className="mb-4 mt-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[var(--txt)]">{order.order_number}</h2>
              <StatusPill status={order.status} />
              {(order.turnaround === "rush" || order.turnaround === "urgent") && (
                <Tag tone={order.turnaround === "urgent" ? "red" : "amber"}>{t.label}</Tag>
              )}
              {late && (
                <Tag tone={slaH < 0 ? "red" : "gray"}>
                  {slaH < 0
                    ? `${Math.abs(slaH)}h late`
                    : slaH === 0
                      ? "Due within the hour"
                      : `Due in ${slaH}h`}
                </Tag>
              )}
            </div>
            <p className="mt-1 text-sm text-[var(--txt2)]">
              {[order.design_name, clientName(client)].filter(Boolean).join(", ")}
            </p>
          </div>
          <p className="flex flex-shrink-0 flex-col items-end gap-1">
            <span className="num text-2xl font-bold text-[var(--txt)]">
              {formatCurrency(Number(order.price || 0))}
            </span>
            {invoice && (
              <Tag tone={invoice.status === "paid" ? "green" : "amber"}>
                {invoice.status === "pending"
                  ? "Unpaid"
                  : invoice.status === "paid"
                    ? "Paid"
                    : invoice.status}
              </Tag>
            )}
          </p>
        </div>

        <section className="mb-4 flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
          {nextStep && (
            <div className="min-w-0 flex-1 border-b border-[var(--border)] pb-4 lg:border-b-0 lg:pb-0">
              <h3 className="font-syne text-base font-bold text-[var(--txt)]">{nextStep[0]}</h3>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-[var(--txt2)]">
                {nextStep[1]}
              </p>
              {(order.status === "review" || order.status === "approved") &&
                (qaRevisionOpen ? (
                  <div className="mt-3">
                    <textarea
                      autoFocus
                      value={qaRevisionNotes}
                      onChange={(e) => setQaRevisionNotes(e.target.value)}
                      rows={3}
                      aria-label="What needs to change"
                      placeholder="What needs to change?"
                      className="input resize-none"
                    />
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={requestRevision}
                        disabled={qaSaving || !qaRevisionNotes.trim()}
                        className={BTN_PRIMARY}
                      >
                        {qaSaving ? "Sending" : "Send to designer"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQaRevisionOpen(false);
                          setQaRevisionNotes("");
                        }}
                        className={BTN}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateStatus(order.status === "review" ? "approved" : "delivered")
                      }
                      disabled={statusLoading}
                      className={BTN_PRIMARY}
                    >
                      {order.status === "review" ? "Approve" : "Send to customer"}
                    </button>
                    <button type="button" onClick={() => setQaRevisionOpen(true)} className={BTN}>
                      Ask for changes
                    </button>
                  </div>
                ))}
              {order.status === "revision" && (
                <button
                  type="button"
                  onClick={assignRevision}
                  disabled={designerLoading}
                  className={`${BTN_PRIMARY} mt-3`}
                >
                  {designerLoading ? "Sending" : "Pass to designer"}
                </button>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:w-[420px] sm:max-w-full sm:flex-shrink-0">
            <label className="text-[13px] font-medium text-[var(--txt2)]">
              Designer
              <select
                value={order.designers?.id ?? ""}
                onChange={(e) => assignDesigner(e.target.value)}
                disabled={designerLoading}
                className={SELECT}
              >
                <option value="">Unassigned</option>
                {designers.map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.users?.full_name ?? d.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[13px] font-medium text-[var(--txt2)]">
              Status
              <select
                value={order.status}
                onChange={(e) => updateStatus(e.target.value)}
                disabled={statusLoading}
                className={SELECT}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s] ?? s}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            {/* Finished files lead once there are any: then they are what to look at. */}
            {outputFiles.length > 0 && finishedFiles}

            <Panel title="What to make">
              <div className="border-t border-[var(--border)] sm:grid sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
                <div className="space-y-5 p-4 sm:border-r sm:border-[var(--border)] sm:px-5">
                  {artworkFiles.length > 0 ? (
                    artworkFiles.map((f: any) => (
                      <Artwork
                        key={f.id}
                        file={f}
                        onPreview={openPreview}
                        onDelete={handleDeleteFile}
                      />
                    ))
                  ) : (
                    <p className="text-sm text-[var(--txt2)]">No artwork uploaded</p>
                  )}
                </div>
                <Facts rows={facts} className="sm:border-t-0" />
              </div>
              {notes.map(([label, value]) => (
                <div
                  key={label}
                  className="border-t border-[var(--border)] px-4 py-3 text-sm sm:px-5"
                >
                  <p className="text-[var(--txt2)]">{label}</p>
                  <p className="mt-1 whitespace-pre-line break-words leading-relaxed text-[var(--txt)]">
                    {value}
                  </p>
                </div>
              ))}
            </Panel>

            {outputFiles.length === 0 && finishedFiles}

            {editLogs.length > 0 && (
              <Panel title="Changes by the customer">
                <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {editLogs.map((log: any) => (
                    <li key={log.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-semibold capitalize text-[var(--txt)]">
                          {log.field_name.replace(/_/g, " ")}
                        </p>
                        <p className="break-words text-[var(--txt2)]">
                          <s>{log.old_value || "empty"}</s> to{" "}
                          <span className="font-medium text-[var(--txt)]">
                            {log.new_value || "empty"}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[12.5px] text-[var(--txt2)]">
                          {log.changer?.full_name ?? "Customer"}, {formatDateTime(log.created_at)}
                          {log.reviewed_by_admin &&
                            `, seen by ${log.reviewer?.full_name ?? "admin"}`}
                        </p>
                      </div>
                      {!log.reviewed_by_admin && (
                        <button type="button" onClick={() => markReviewed(log.id)} className={BTN}>
                          Mark seen
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>

          <div className="space-y-4">
            <OrderMessages
              orderId={order.id}
              messages={messages}
              viewer="admin"
              canSend={Boolean(client?.user_id)}
            />

            <Panel title="Customer" link={{ label: "All clients", href: "/admin/clients" }}>
              <Facts
                rows={[
                  ["Name", clientUser?.full_name],
                  ["Company", client?.company_name],
                  ["Email", clientUser?.email],
                  ["Phone", client?.phone || asked["Phone / WhatsApp"]],
                  ["Monthly volume", asked["Monthly volume"]],
                  ["Group", client?.tier === "vip" ? "VIP" : null],
                ].filter(([, value]) => value)}
              />
            </Panel>

            {invoice && (
              <Panel title="Invoice">
                <Facts
                  rows={[
                    ["Amount", formatCurrency(Number(invoice.amount))],
                    invoice.paid_at
                      ? ["Paid", formatDateTime(invoice.paid_at)]
                      : ["Due", invoice.due_at ? formatDate(invoice.due_at) : null],
                  ].filter(([, value]) => value)}
                />
                <div className="border-t border-[var(--border)] p-4 sm:px-5">
                  {checkoutModalOpen ? (
                    <div className="space-y-2">
                      <input
                        autoFocus
                        type="url"
                        value={checkoutUrlInput}
                        onChange={(e) => setCheckoutUrlInput(e.target.value)}
                        aria-label="Payment link"
                        placeholder="Paste a payment link"
                        className="input"
                      />
                      <p className="text-[13px] text-[var(--txt2)]">
                        Optional. Customers can already pay from their Invoices page.
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={saveCheckoutLink}
                          disabled={checkoutLoading}
                          className={BTN_PRIMARY}
                        >
                          {checkoutLoading ? "Saving" : "Save link"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutModalOpen(false);
                            setCheckoutUrlInput("");
                          }}
                          className={BTN}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {invoice.status === "pending" && (
                        <Link href="/admin/invoices" className={BTN}>
                          Record payment
                        </Link>
                      )}
                      {invoice.status === "pending" &&
                        (hasCheckoutUrl ? (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(invoice.payoneer_checkout_url);
                              toast.success("Link copied");
                            }}
                            className={BTN}
                          >
                            Copy pay link
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setCheckoutModalOpen(true);
                              setCheckoutUrlInput("");
                            }}
                            className={BTN}
                          >
                            Add pay link
                          </button>
                        ))}
                      <button type="button" onClick={downloadPDF} className={BTN}>
                        PDF
                      </button>
                    </div>
                  )}
                </div>
              </Panel>
            )}

            <Panel title="History">
              <Facts
                rows={[
                  ...timeline.map((e) => [
                    e.detail ? `${e.label} to ${e.detail}` : e.label,
                    formatDateTime(e.date),
                  ]),
                  ...(order.sla_deadline ? [["Deadline", formatDateTime(order.sla_deadline)]] : []),
                ]}
              />
            </Panel>
          </div>
        </div>
      </div>

      {/* Preview overlay — stays on the page, never opens a new tab */}
      {previewFile && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6"
          style={{ background: "rgba(2,6,23,0.82)" }}
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-[980px] flex-col overflow-hidden rounded-xl border"
            style={{ background: "var(--surface)", borderColor: "var(--border2)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center gap-3 border-b px-4 py-3"
              style={{ borderColor: "var(--border)" }}
            >
              {previewFile.kind === "pdf" && (
                <span
                  className="rounded px-1.5 py-0.5 text-[12px] font-extrabold text-white"
                  style={{ background: "#DC2626", letterSpacing: "0.04em" }}
                >
                  PDF
                </span>
              )}
              <span
                className="min-w-0 flex-1 truncate text-xs font-bold"
                style={{ color: "var(--txt)" }}
                title={previewFile.name}
              >
                {previewFile.name}
              </span>
              <button
                onClick={() => saveFile(previewFile.url, previewFile.name)}
                className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold"
                style={{
                  background: "var(--elevated)",
                  borderColor: "var(--border2)",
                  color: "var(--txt2)",
                  cursor: "pointer",
                }}
              >
                <Download size={12} /> Download
              </button>
              <button
                onClick={() => setPreviewFile(null)}
                aria-label="Close preview"
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg"
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--txt2)",
                  cursor: "pointer",
                }}
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="flex items-center justify-center overflow-auto"
              style={{
                background: previewFile.kind === "pdf" ? "#e2e8f0" : "#0b1220",
                padding: previewFile.kind === "pdf" ? 16 : 0,
              }}
            >
              {previewFile.kind === "pdf" ? (
                <div
                  className="w-full overflow-hidden rounded-md"
                  style={{
                    background: "#fff",
                    boxShadow: "0 6px 24px rgba(15,23,42,0.22)",
                  }}
                >
                  <PdfPreviewFrame
                    url={previewFile.url}
                    title={previewFile.name}
                    style={{ width: "100%", height: "74vh" }}
                  />
                </div>
              ) : (
                <img
                  src={previewFile.url}
                  alt={previewFile.name}
                  className="max-h-[78vh] max-w-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

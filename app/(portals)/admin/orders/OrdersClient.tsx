// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { StatusPill } from "@/components/portals/Dash";
import {
  BTN_PRIMARY,
  EmptyNote,
  FilterTabs,
  SearchBox,
  TH,
  Tag,
} from "@/components/portals/ListTools";
import {
  formatCurrency,
  formatDate,
  STATUS_LABEL,
  TURNAROUND_OPTIONS,
  clientName,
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
  "min-h-[40px] w-[150px] cursor-pointer rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--txt)]";

export function AdminOrdersClient({
  orders,
  designers,
  unreviewedEdits = {} as Record<string, number>,
  initialStatus,
}) {
  const router = useRouter();
  const [, startTx] = useTransition();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(STATUSES.includes(initialStatus) ? initialStatus : "all");
  const [loading, setLoading] = useState<string | null>(null);

  async function updateStatus(orderId: string, newStatus: string) {
    setLoading(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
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
      setLoading(null);
    }
  }

  async function assignDesigner(orderId: string, designerId: string) {
    setLoading(orderId + "-d");
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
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
      setLoading(null);
    }
  }

  const invoiceOf = (o) => (Array.isArray(o.invoices) ? o.invoices[0] : o.invoices);
  const isUnpaid = (o) => invoiceOf(o)?.status === "pending" && o.status !== "cancelled";

  const filtered = orders.filter((o) => {
    const q = search.trim().toLowerCase();
    const mq =
      !q ||
      o.order_number?.toLowerCase().includes(q) ||
      clientName(o.clients).toLowerCase().includes(q);
    const mf = filter === "all" || (filter === "unpaid" ? isUnpaid(o) : o.status === filter);
    return mq && mf;
  });

  const tabs = [
    { key: "all", label: "All", count: orders.length },
    { key: "unpaid", label: "Unpaid", count: orders.filter(isUnpaid).length },
    ...STATUSES.map((s) => ({
      key: s,
      label: STATUS_LABEL[s],
      count: orders.filter((o) => o.status === s).length,
    })),
  ];

  const payTag = (o) => {
    const inv = invoiceOf(o);
    if (!inv) return null;
    if (inv.status === "paid") return <Tag tone="green">Paid</Tag>;
    if (inv.status === "pending" && !isUnpaid(o)) return null;
    if (inv.status === "pending") return <Tag tone="amber">Unpaid</Tag>;
    return <Tag>{STATUS_LABEL[inv.status] ?? inv.status}</Tag>;
  };
  // Standard is the default, so only the faster orders are worth marking.
  const speedTag = (o) =>
    o.turnaround === "urgent" || o.turnaround === "rush" ? (
      <Tag tone={o.turnaround === "urgent" ? "red" : "amber"}>
        {TURNAROUND_OPTIONS[o.turnaround].label}
      </Tag>
    ) : null;
  const editTag = (o) => (unreviewedEdits[o.id] > 0 ? <Tag tone="blue">Edited</Tag> : null);
  const busy = (o) => loading === o.id || loading === o.id + "-d";

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mb-4 space-y-3">
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search order number or client"
        />
        <FilterTabs tabs={tabs} value={filter} onChange={setFilter} label="Filter orders" />
      </div>

      {filtered.length === 0 ? (
        <EmptyNote
          title={orders.length === 0 ? "No orders yet" : "No orders match"}
          body={
            orders.length === 0
              ? "New orders appear here as soon as a customer places one."
              : "Try another filter or a shorter search."
          }
        />
      ) : (
        <>
          <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] lg:hidden">
            {filtered.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/admin/orders/${o.id}`}
                  className="block px-4 py-3.5 no-underline active:bg-[var(--elevated)]"
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-[15px] font-semibold text-[var(--txt)]">
                      {clientName(o.clients)}
                    </span>
                    <span className="num text-[15px] font-bold text-[var(--txt)]">
                      {formatCurrency(Number(o.price || 0))}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-[var(--txt2)]">
                    {[
                      o.order_number,
                      o.service_tiers?.label,
                      formatDate(o.created_at, { month: "short", day: "numeric" }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    <StatusPill status={o.status} />
                    {isUnpaid(o) && payTag(o)}
                    {speedTag(o)}
                    {editTag(o)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] lg:block">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  {["Order", "Client", "Service", "Designer", "Status", "Price"].map((h) => (
                    <th key={h} className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => router.push(`/admin/orders/${o.id}`)}
                    className="cursor-pointer transition-colors hover:bg-[var(--elevated)]"
                    style={{ opacity: busy(o) ? 0.6 : 1 }}
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="whitespace-nowrap text-sm font-semibold text-[#1D4ED8] no-underline hover:underline"
                      >
                        {o.order_number}
                      </Link>
                      <span className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-[var(--txt2)]">
                        {formatDate(o.created_at, { month: "short", day: "numeric" })}
                        {editTag(o)}
                      </span>
                    </td>
                    <td className="max-w-[220px] px-4 py-3 text-sm font-medium text-[var(--txt)]">
                      {clientName(o.clients)}
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--txt2)]">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {o.service_tiers?.label ?? "—"}
                        {speedTag(o)}
                      </span>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={o.designers?.id ?? ""}
                        onChange={(e) => assignDesigner(o.id, e.target.value)}
                        disabled={!!loading}
                        aria-label={`Designer for ${o.order_number}`}
                        className={SELECT}
                      >
                        <option value="">Unassigned</option>
                        {designers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.users?.full_name ?? d.id}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        <select
                          value={o.status}
                          onChange={(e) => updateStatus(o.id, e.target.value)}
                          disabled={!!loading}
                          aria-label={`Status of ${o.order_number}`}
                          className={SELECT}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {STATUS_LABEL[s] ?? s}
                            </option>
                          ))}
                        </select>
                        {o.status === "review" && (
                          <button
                            type="button"
                            onClick={() => updateStatus(o.id, "delivered")}
                            disabled={!!loading}
                            className={BTN_PRIMARY}
                          >
                            Deliver
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="num text-sm font-bold text-[var(--txt)]">
                          {formatCurrency(Number(o.price || 0))}
                        </span>
                        {payTag(o)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

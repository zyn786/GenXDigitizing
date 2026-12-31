// @ts-nocheck
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Panel, StatRow, StatusPill } from "@/components/portals/Dash";
import {
  BTN,
  BTN_PRIMARY,
  ConfirmButton,
  EmptyNote,
  FilterTabs,
  SearchBox,
  Tag,
} from "@/components/portals/ListTools";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate, formatRelative, getInitials, clientName } from "@/lib/utils";

const GROUPS = [
  { key: "all", label: "All", has: () => true },
  { key: "ordered", label: "Have ordered", has: (c) => c.order_count > 0 },
  { key: "none", label: "No orders", has: (c) => c.order_count === 0 },
  { key: "vip", label: "VIP", has: (c) => c.tier === "vip" },
  { key: "off", label: "Deactivated", has: (c) => c.users?.is_active === false },
];
const SORTS = {
  spent: { label: "Most spent", by: (a, b) => Number(b.ltv ?? 0) - Number(a.ltv ?? 0) },
  recent: {
    label: "Last order",
    by: (a, b) => (b.last_order ?? "").localeCompare(a.last_order ?? ""),
  },
  newest: {
    label: "Newest",
    by: (a, b) => (b.joined_at ?? "").localeCompare(a.joined_at ?? ""),
  },
  name: { label: "Name", by: (a, b) => clientName(a).localeCompare(clientName(b)) },
};
const TIER_LABEL: Record<string, string> = { vip: "VIP", active: "Active", new: "New" };
export function AdminClientsClient({ clients, openId }: { clients: any[]; openId?: string }) {
  const router = useRouter();
  const supabase = createClient();
  const [, startTx] = useTransition();

  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [sort, setSort] = useState<keyof typeof SORTS>("spent");
  const [detailId, setDetailId] = useState<string | null>(null);
  // Read from the list, so a change made here shows as soon as it is saved.
  const detail = clients.find((c) => c.id === detailId) ?? null;
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const q = search.trim().toLowerCase();
  const filtered = clients
    .filter(
      (c) =>
        GROUPS.find((g) => g.key === group)?.has(c) &&
        (!q || [clientName(c), c.users?.email, c.phone].some((v) => v?.toLowerCase().includes(q)))
    )
    .sort(SORTS[sort].by);

  async function openDetail(client: any) {
    setDetailId(client.id);
    setOrders([]);
    setLoadingDetail(true);
    const { data } = await supabase
      .from("orders")
      .select("id, order_number, status, price, turnaround, created_at, service_tiers(label)")
      .eq("client_id", client.id)
      .order("created_at", { ascending: false })
      .limit(10);
    setOrders(data ?? []);
    setLoadingDetail(false);
  }

  // ?client=<id> opens that customer, as the Email page links to.
  useEffect(() => {
    if (openId && clients.some((c) => c.id === openId)) void openDetail({ id: openId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  async function toggleActive(client: any) {
    const { error } = await supabase
      .from("users")
      .update({ is_active: !client.users?.is_active } as any)
      .eq("id", client.users?.id);
    if (error) {
      toast.error("Failed to update");
      return;
    }
    toast.success(client.users?.is_active ? "Account deactivated" : "Account activated");
    startTx(() => router.refresh());
  }

  async function upgradeTier(clientId: string, t: string) {
    const { error } = await supabase
      .from("clients")
      .update({ tier: t } as any)
      .eq("id", clientId);
    if (error) {
      toast.error("Failed");
      return;
    }
    toast.success(`Moved to ${TIER_LABEL[t]}`);
    startTx(() => router.refresh());
  }

  // ── Detail view ──────────────────────────────────────────
  if (detail) {
    const u = detail.users;
    const facts = [
      ["Email", u?.email || "—"],
      ["Phone", detail.phone || "—"],
      ["Country", detail.country || "—"],
      ["Joined", detail.joined_at ? formatDate(detail.joined_at) : "—"],
      ["Last sign-in", u?.last_sign_in ? formatRelative(u.last_sign_in) : "Never"],
    ];
    return (
      <div className="portal-content" style={{ background: "var(--bg)" }}>
        <button type="button" onClick={() => setDetailId(null)} className={BTN}>
          <ArrowLeft size={15} aria-hidden="true" /> All clients
        </button>
        <div className="mb-5 mt-4 flex flex-wrap items-center gap-2.5">
          <h2 className="font-syne text-xl font-bold text-[var(--txt)]">{clientName(detail)}</h2>
          {detail.tier === "vip" && <Tag tone="amber">VIP</Tag>}
          {u?.is_active === false && <Tag tone="red">Deactivated</Tag>}
          {u?.email && (
            <Link
              href={`/admin/email?client=${detail.id}&blank=1`}
              className={`${BTN_PRIMARY} ml-auto`}
            >
              Write email
            </Link>
          )}
        </div>
        <StatRow
          className="mb-4"
          stats={[
            { label: "Spent", value: formatCurrency(Number(detail.ltv ?? 0)) },
            { label: "Orders", value: String(detail.order_count ?? 0) },
            {
              label: "Last order",
              value: detail.last_order
                ? formatDate(detail.last_order, { month: "short", day: "numeric" })
                : "None",
            },
          ]}
        />

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Panel title="Details">
            <dl className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {facts.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 px-4 py-2.5 text-sm sm:px-5">
                  <dt className="text-[var(--txt2)]">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-[var(--txt)]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] px-4 py-3.5 sm:px-5">
              <select
                value={detail.tier}
                onChange={(e) => upgradeTier(detail.id, e.target.value)}
                aria-label="Client group"
                className="min-h-[40px] flex-1 rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-3 text-sm text-[var(--txt)]"
              >
                {["new", "active", "vip"].map((t) => (
                  <option key={t} value={t}>
                    {TIER_LABEL[t]}
                  </option>
                ))}
              </select>
              {u?.is_active ? (
                <ConfirmButton
                  label="Deactivate account"
                  ask="Yes, deactivate"
                  onConfirm={() => toggleActive(detail)}
                />
              ) : (
                <button type="button" onClick={() => toggleActive(detail)} className={BTN}>
                  Activate account
                </button>
              )}
            </div>
          </Panel>

          <Panel title="Latest orders">
            {loadingDetail || orders.length === 0 ? (
              <p className="border-t border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--txt2)]">
                {loadingDetail ? "Loading" : "No orders yet"}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {orders.map((o) => (
                  <li key={o.id}>
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="flex items-center gap-3 px-4 py-3 no-underline hover:bg-[var(--elevated)] sm:px-5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-[var(--txt)]">
                          {o.order_number}
                        </span>
                        <span className="block truncate text-[13px] text-[var(--txt2)]">
                          {[
                            o.service_tiers?.label,
                            formatDate(o.created_at, { month: "short", day: "numeric" }),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <StatusPill status={o.status} />
                      <span className="num text-sm font-bold text-[var(--txt)]">
                        {formatCurrency(Number(o.price || 0))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    );
  }

  // ── List view ────────────────────────────────────────────
  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mb-4 space-y-3">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <SearchBox value={search} onChange={setSearch} placeholder="Search clients" />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}
            aria-label="Sort clients"
            className="min-h-[44px] w-[132px] flex-shrink-0 rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-2.5 text-[13px] font-semibold text-[var(--txt)]"
          >
            {Object.entries(SORTS).map(([key, s]) => (
              <option key={key} value={key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <FilterTabs
          label="Filter clients"
          value={group}
          onChange={setGroup}
          tabs={GROUPS.map((g) => ({ ...g, count: clients.filter(g.has).length }))}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyNote
          title={clients.length === 0 ? "No clients yet" : "No clients match"}
          body={
            clients.length === 0
              ? "Customers appear here when they create an account."
              : "Try another filter or a shorter search."
          }
        />
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {filtered.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => openDetail(c)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--elevated)] sm:px-5"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[#EFF4FF] text-[13px] font-bold text-[#1D4ED8]"
                >
                  {getInitials(clientName(c))}
                </span>
                <span className="grid min-w-0 flex-1 md:grid-cols-[minmax(0,1fr)_140px_120px] md:items-center md:gap-4">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-[var(--txt)]">
                        {clientName(c)}
                      </span>
                      {c.tier === "vip" && <Tag tone="amber">VIP</Tag>}
                      {c.users?.is_active === false && <Tag tone="red">Deactivated</Tag>}
                    </span>
                    <span className="block truncate text-[13px] text-[var(--txt2)]">
                      {c.users?.email || "No email"}
                    </span>
                  </span>
                  <span className="hidden truncate text-[13px] text-[var(--txt2)] md:block">
                    {c.country}
                  </span>
                  <span className="hidden text-[13px] text-[var(--txt2)] md:block">
                    {c.last_order ? (
                      <>
                        <span className="block">Last order</span>
                        {formatDate(c.last_order)}
                      </>
                    ) : c.joined_at ? (
                      <>
                        <span className="block">Joined</span>
                        {formatDate(c.joined_at)}
                      </>
                    ) : null}
                  </span>
                </span>
                <span className="w-[76px] flex-shrink-0 text-right">
                  {c.order_count > 0 ? (
                    <>
                      <span className="num block text-[15px] font-bold text-[var(--txt)]">
                        {formatCurrency(Number(c.ltv ?? 0))}
                      </span>
                      <span className="block text-[13px] text-[var(--txt2)]">
                        {c.order_count} order{c.order_count === 1 ? "" : "s"}
                      </span>
                    </>
                  ) : (
                    <span className="block text-[13px] text-[var(--txt2)]">No orders</span>
                  )}
                </span>
                <ChevronRight
                  size={16}
                  aria-hidden="true"
                  className="hidden flex-shrink-0 text-[var(--txt3)] sm:block"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

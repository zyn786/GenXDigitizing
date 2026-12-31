// @ts-nocheck
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Panel, StatusPill } from "@/components/portals/Dash";
import { BTN, EmptyNote, FilterTabs, SearchBox, Tag } from "@/components/portals/ListTools";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate, formatRelative, getInitials, clientName } from "@/lib/utils";

const TIER_LABEL: Record<string, string> = { vip: "VIP", active: "Active", new: "New" };
export function AdminClientsClient({ clients, openId }: { clients: any[]; openId?: string }) {
  const router = useRouter();
  const supabase = createClient();
  const [, startTx] = useTransition();

  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  // Read from the list, so a change made here shows as soon as it is saved.
  const detail = clients.find((c) => c.id === detailId) ?? null;
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const filtered = clients.filter((c) => {
    const mq =
      !search ||
      clientName(c).toLowerCase().includes(search.toLowerCase()) ||
      c.users?.email?.toLowerCase().includes(search.toLowerCase());
    const mt = tier === "all" || c.tier === tier;
    return mq && mt;
  });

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
      ["Joined", formatDate(detail.joined_at)],
      ["Last sign-in", u?.last_sign_in ? formatRelative(u.last_sign_in) : "Never"],
      ["Orders", detail.order_count ?? 0],
      ["Total spent", formatCurrency(Number(detail.ltv ?? 0))],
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
        </div>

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
              <button type="button" onClick={() => toggleActive(detail)} className={BTN}>
                {u?.is_active ? "Deactivate account" : "Activate account"}
              </button>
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
        <SearchBox value={search} onChange={setSearch} placeholder="Search name or email" />
        <FilterTabs
          label="Filter clients"
          value={tier}
          onChange={setTier}
          tabs={[
            { key: "all", label: "All", count: clients.length },
            ...["new", "active", "vip"].map((t) => ({
              key: t,
              label: TIER_LABEL[t],
              count: clients.filter((c) => c.tier === t).length,
            })),
          ]}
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
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold text-[var(--txt)]">
                      {clientName(c)}
                    </span>
                    {c.tier === "vip" && <Tag tone="amber">VIP</Tag>}
                  </span>
                  <span className="block truncate text-[13px] text-[var(--txt2)]">
                    {[c.users?.email, c.country].filter(Boolean).join(" · ") || "—"}
                  </span>
                </span>
                <span className="flex-shrink-0 text-right">
                  <span className="num block text-[15px] font-bold text-[var(--txt)]">
                    {formatCurrency(Number(c.ltv ?? 0))}
                  </span>
                  <span className="block text-[13px] text-[var(--txt2)]">
                    {c.order_count ?? 0} order{c.order_count === 1 ? "" : "s"}
                  </span>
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

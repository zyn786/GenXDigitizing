// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight, Plus } from "lucide-react";
import { Panel, StatusPill } from "@/components/portals/Dash";
import { BTN, BTN_PRIMARY, ConfirmButton, EmptyNote, Tag } from "@/components/portals/ListTools";
import { createClient } from "@/lib/supabase/client";
import { formatDate, getInitials } from "@/lib/utils";

const rating = (d) => (d.review_count > 0 ? `${d.avg_rating.toFixed(1)} of 5` : "No reviews");
const hours = (d) => {
  const h = Number(d.avg_turnaround_h ?? 0);
  return h > 0 ? `${h.toFixed(h < 10 ? 1 : 0)} hours` : "No data";
};

export function AdminDesignersClient({ designers }: { designers: any[] }) {
  const router = useRouter();
  const supabase = createClient();
  const [, startTx] = useTransition();
  const [detailId, setDetailId] = useState<string | null>(null);
  // Read from the list, so a change made here shows as soon as it is saved.
  const detail = designers.find((d) => d.id === detailId) ?? null;
  const [dOrders, setDOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPass, setNewPass] = useState("");
  const [adding, setAdding] = useState(false);

  async function openDetail(d: any) {
    setDetailId(d.id);
    setDOrders([]);
    setLoading(true);
    const { data } = await supabase
      .from("orders")
      .select(
        "id, order_number, status, turnaround, created_at, clients(company_name), service_tiers(label)"
      )
      .eq("designer_id", d.id)
      .order("created_at", { ascending: false })
      .limit(15);
    setDOrders(data ?? []);
    setLoading(false);
  }

  async function toggleActive(d: any) {
    const { error } = await supabase
      .from("users")
      .update({ is_active: !d.users?.is_active } as any)
      .eq("id", d.users?.id);
    if (error) {
      toast.error("Failed");
      return;
    }
    toast.success(d.users?.is_active ? "Deactivated" : "Activated");
    startTx(() => router.refresh());
  }

  async function addDesigner() {
    if (!newEmail || !newName || !newPass) {
      toast.error("All fields are required");
      return;
    }
    if (newPass.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setAdding(true);
    try {
      const res = await fetch("/api/admin/create-designer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail.trim(),
          full_name: newName.trim(),
          password: newPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }
      toast.success(`${newName.trim()} added as designer`);
      setShowAddForm(false);
      setNewEmail("");
      setNewName("");
      setNewPass("");
      startTx(() => router.refresh());
    } catch {
      toast.error("Network error");
    } finally {
      setAdding(false);
    }
  }

  /* ── Detail view ──────────────────────────────────────────── */
  if (detail) {
    const u = detail.users;
    const facts = [
      ["Email", u?.email || "—"],
      ["Joined", formatDate(u?.created_at)],
      ["Working on", detail.active_orders ?? 0],
      ["Completed", detail.completed_orders ?? 0],
      [
        "Rating",
        detail.review_count > 0
          ? `${rating(detail)}, ${detail.review_count} reviewed`
          : rating(detail),
      ],
      ["Average time", hours(detail)],
      ["Orders sent back", `${Number(detail.revision_rate ?? 0).toFixed(0)}%`],
      ["Skills", detail.specialties?.length ? detail.specialties.join(", ") : "—"],
    ];
    return (
      <div className="portal-content" style={{ background: "var(--bg)" }}>
        <button type="button" onClick={() => setDetailId(null)} className={BTN}>
          <ArrowLeft size={15} aria-hidden="true" /> All designers
        </button>
        <div className="mb-5 mt-4 flex flex-wrap items-center gap-2.5">
          <h2 className="font-syne text-xl font-bold text-[var(--txt)]">{u?.full_name}</h2>
          {!u?.is_active && <Tag tone="red">Deactivated</Tag>}
          {detail.late_orders > 0 && <Tag tone="red">{detail.late_orders} late</Tag>}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <Panel title="Details">
              <dl className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {facts.map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 px-4 py-2.5 text-sm sm:px-5"
                  >
                    <dt className="flex-shrink-0 text-[var(--txt2)]">{label}</dt>
                    <dd className="min-w-0 break-words text-right font-medium text-[var(--txt)]">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="border-t border-[var(--border)] px-4 py-3.5 sm:px-5">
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
            <Panel title="Record a payout">
              <div className="px-4 pb-4 sm:px-5">
                <p className="mb-3 text-sm text-[var(--txt2)]">
                  Pay the designer first. This keeps a record and tells them; it does not send
                  money.
                </p>
                <PayoutForm
                  key={detail.id}
                  designerId={detail.id}
                  designerName={u?.full_name ?? ""}
                />
              </div>
            </Panel>
          </div>

          <Panel title="Latest jobs">
            {loading || dOrders.length === 0 ? (
              <p className="border-t border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--txt2)]">
                {loading ? "Loading" : "No jobs yet"}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {dOrders.map((o) => (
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
                          {[o.clients?.company_name, o.service_tiers?.label]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <StatusPill status={o.status} />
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

  /* ── List view ────────────────────────────────────────── */
  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      {!showAddForm && (
        <div className="mb-4 flex justify-end">
          <button type="button" onClick={() => setShowAddForm(true)} className={BTN_PRIMARY}>
            <Plus size={15} aria-hidden="true" /> Add designer
          </button>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addDesigner();
          }}
          className="mb-4 rounded-xl border border-[var(--border2)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <h2 className="mb-3 font-syne text-base font-bold text-[var(--txt)]">Add a designer</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Full name", newName, setNewName, "text", "name"],
              ["Email", newEmail, setNewEmail, "email", "off"],
              ["Password, 6 or more characters", newPass, setNewPass, "password", "new-password"],
            ].map(([label, value, set, type, auto]) => (
              <label key={label} className="text-[13px] font-medium text-[var(--txt2)]">
                {label}
                <input
                  type={type}
                  value={value}
                  autoComplete={auto}
                  onChange={(e) => set(e.target.value)}
                  className="input mt-1 w-full"
                />
              </label>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={adding} className={BTN_PRIMARY}>
              {adding ? "Adding" : "Add designer"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setNewEmail("");
                setNewName("");
                setNewPass("");
              }}
              className={BTN}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {designers.length === 0 ? (
        <EmptyNote title="No designers yet" body="Add one to start assigning orders." />
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {designers.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => openDetail(d)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--elevated)] sm:px-5"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[#EFF4FF] text-[13px] font-bold text-[#1D4ED8]"
                >
                  {getInitials(d.users?.full_name ?? "")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="max-w-full truncate text-[15px] font-semibold text-[var(--txt)]">
                      {d.users?.full_name ?? "—"}
                    </span>
                    {!d.users?.is_active && <Tag tone="red">Deactivated</Tag>}
                    {d.late_orders > 0 && <Tag tone="red">{d.late_orders} late</Tag>}
                  </span>
                  <span className="block truncate text-[13px] text-[var(--txt2)]">
                    <span className="md:hidden">
                      {d.completed_orders} completed, {rating(d).toLowerCase()}
                    </span>
                    <span className="hidden md:inline">{d.users?.email}</span>
                  </span>
                </span>
                {[
                  ["Completed", d.completed_orders],
                  ["Average time", hours(d)],
                  ["Rating", rating(d)],
                ].map(([label, value]) => (
                  <span key={label} className="hidden w-[110px] flex-shrink-0 md:block">
                    <span className="block text-[13px] text-[var(--txt2)]">{label}</span>
                    <span className="num block text-sm font-semibold text-[var(--txt)]">
                      {value}
                    </span>
                  </span>
                ))}
                <span className="w-[72px] flex-shrink-0 text-right">
                  <span className="num block text-[15px] font-bold text-[var(--txt)]">
                    {d.active_orders}
                  </span>
                  <span className="block text-[13px] text-[var(--txt2)]">
                    open job{d.active_orders === 1 ? "" : "s"}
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

function PayoutForm({ designerId, designerName }: { designerId: string; designerName: string }) {
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [paying, setPaying] = useState(false);

  async function send() {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    setPaying(true);
    try {
      const res = await fetch(`/api/designers/${designerId}/payout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(amount),
          currency: "USD",
          description: desc || `Payout to ${designerName}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Payout failed");
        return;
      }
      toast.success(`Payout of $${amount} to ${designerName} recorded`);
      setAmount("");
      setDesc("");
    } catch {
      toast.error("Network error");
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="number"
          min="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-label="Amount in USD"
          placeholder="Amount (USD)"
          className="input sm:w-40"
        />
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          aria-label="Description"
          placeholder="Description (optional)"
          className="input flex-1"
        />
      </div>
      <button type="button" onClick={send} disabled={paying || !amount} className={BTN_PRIMARY}>
        {paying ? "Saving" : "Record payout"}
      </button>
    </div>
  );
}

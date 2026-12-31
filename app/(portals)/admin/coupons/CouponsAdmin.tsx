// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { BTN, BTN_PRIMARY, BTN_QUIET, EmptyNote, Tag } from "@/components/portals/ListTools";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";

const EMPTY = { code: "", type: "percentage", value: "", expires: "", max: "", once: true };

const discountText = (c) =>
  c.discount_type === "percentage"
    ? `${Number(c.discount_value)}% off`
    : `$${Number(c.discount_value)} off`;
const isFree = (c) => c.discount_type === "percentage" && Number(c.discount_value) >= 100;
const isOver = (c) =>
  (c.expires_at && new Date(c.expires_at) < new Date()) ||
  (c.max_redemptions !== null && c.current_redemptions >= c.max_redemptions);
const isRunning = (c) => c.status === "active" && !isOver(c);

/** Letters and digits that are hard to mix up when read aloud. */
function randomPart() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => letters[n % 31]).join("");
}

interface Client {
  id: string;
  userId: string;
  name: string;
  email: string;
}

export function CouponsAdmin({ coupons, clients }: { coupons: any[]; clients: Client[] }) {
  const router = useRouter();
  const [, startTx] = useTransition();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState<string | null>(null);
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => startTx(() => router.refresh());
  const set = (part: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...part }));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create");
    const { error } = await createClient()
      .from("coupons")
      .insert({
        code: form.code.trim().toUpperCase(),
        discount_type: form.type,
        discount_value: Number(form.value),
        // Good until the end of the chosen day.
        expires_at: form.expires ? new Date(`${form.expires}T23:59:59`).toISOString() : null,
        max_redemptions: form.max ? Number(form.max) : null,
        is_first_order_only: form.once,
        status: "active",
      });
    setBusy(null);
    if (error) {
      toast.error(
        error.code === "23505" ? "That code already exists." : "Could not make the coupon."
      );
      return;
    }
    toast.success("Coupon is running");
    setForm(EMPTY);
    setCreating(false);
    refresh();
  }

  async function setRunning(c, on: boolean) {
    setBusy(c.id);
    const { data, error } = await createClient()
      .from("coupons")
      .update({ status: on ? "active" : "disabled" })
      .eq("id", c.id)
      .select("id");
    setBusy(null);
    // A refused update returns no error and no rows.
    if (error || !data?.length) {
      toast.error("Could not change the coupon.");
      return;
    }
    toast.success(on ? `${c.code} is on` : `${c.code} is off`);
    refresh();
  }

  /** Makes a code of the same value that works once, and tells the customer. */
  async function send(e: React.FormEvent, c) {
    e.preventDefault();
    const client = clients.find((x) => x.id === clientId);
    if (!client) return;
    setBusy(c.id);
    const code = `${c.code}-${randomPart()}`;
    const { error } = await createClient()
      .from("coupons")
      .insert({
        code,
        description: `For ${client.name}`,
        discount_type: c.discount_type,
        discount_value: c.discount_value,
        max_redemptions: 1,
        is_first_order_only: false,
        status: "active",
      });
    if (error) {
      setBusy(null);
      toast.error("Could not make the code. Nothing was sent.");
      return;
    }
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: client.userId,
        type: "system",
        title: "You have a discount",
        body: `Use code ${code} for ${discountText(c)} your next order.`,
        action_url: "/client/new-order",
      }),
    }).catch(() => null);
    setBusy(null);
    if (res?.ok) toast.success(`${code} sent to ${client.name}`);
    else toast.warning(`Code ${code} works, but the message was not sent. Copy it to them.`);
    setSending(null);
    setClientId("");
    refresh();
  }

  async function copy(code: string) {
    await navigator.clipboard.writeText(code);
    toast.success(`Copied ${code}`);
  }

  const list = [...coupons].sort((a, b) => Number(isRunning(b)) - Number(isRunning(a)));

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      {creating ? (
        <form
          onSubmit={create}
          className="mb-4 rounded-xl border border-[var(--border2)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <h2 className="mb-3 font-syne text-base font-bold text-[var(--txt)]">New coupon</h2>
          <div className="grid grid-cols-2 gap-3 text-[13px] font-medium text-[var(--txt2)] lg:grid-cols-4">
            <label className="col-span-2 lg:col-span-1">
              Code
              <input
                autoFocus
                required
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9\-]+"
                title="Letters, numbers and dashes"
                value={form.code}
                onChange={(e) => set({ code: e.target.value })}
                placeholder="SUMMER20"
                className="input mt-1 w-full uppercase placeholder:normal-case"
              />
            </label>
            <div className="col-span-2 lg:col-span-1">
              <span id="discount-label">Discount</span>
              <div className="mt-1 flex gap-2" role="group" aria-labelledby="discount-label">
                <input
                  type="number"
                  required
                  min="1"
                  max={form.type === "percentage" ? "100" : "999"}
                  value={form.value}
                  onChange={(e) => set({ value: e.target.value })}
                  aria-label="Amount"
                  placeholder="20"
                  className="input min-w-0 flex-1"
                />
                <select
                  value={form.type}
                  onChange={(e) => set({ type: e.target.value })}
                  aria-label="Percent or dollars"
                  className="input w-[116px]"
                >
                  <option value="percentage">Percent</option>
                  <option value="fixed_amount">Dollars</option>
                </select>
              </div>
            </div>
            <label>
              Last day
              <input
                type="date"
                value={form.expires}
                onChange={(e) => set({ expires: e.target.value })}
                className="input mt-1 w-full"
              />
            </label>
            <label>
              Total uses
              <input
                type="number"
                min="1"
                value={form.max}
                onChange={(e) => set({ max: e.target.value })}
                placeholder="No limit"
                className="input mt-1 w-full"
              />
            </label>
          </div>
          <label className="mt-3 flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-[var(--txt)]">
            <input
              type="checkbox"
              checked={form.once}
              onChange={(e) => set({ once: e.target.checked })}
              className="h-4 w-4"
            />
            Each customer can use it once
          </label>
          {form.type === "percentage" && Number(form.value) >= 100 && (
            <p className="mb-3 text-sm text-[#C2410C]">
              This makes an order free. Set a small number of total uses.
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={busy === "create"} className={BTN_PRIMARY}>
              {busy === "create" ? "Saving" : "Make coupon"}
            </button>
            <button type="button" onClick={() => setCreating(false)} className={BTN}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-4 flex justify-end">
          <button type="button" onClick={() => setCreating(true)} className={BTN_PRIMARY}>
            <Plus size={15} aria-hidden="true" /> New coupon
          </button>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyNote title="No coupons yet" body="Make one, then send it or share the code." />
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {list.map((c) => {
            const running = isRunning(c);
            const used = c.current_redemptions ?? 0;
            return (
              <li
                key={c.id}
                className="px-4 py-3.5 sm:px-5"
                style={{ opacity: busy === c.id ? 0.6 : 1 }}
              >
                <div className="md:flex md:items-center md:justify-between md:gap-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-bold text-[var(--txt)]">
                      <span className="break-all">{c.code}</span>
                      <span className="font-semibold text-[var(--txt2)]">{discountText(c)}</span>
                      {running ? (
                        <Tag tone="green">On</Tag>
                      ) : (
                        <Tag>{c.status === "active" ? "Finished" : "Off"}</Tag>
                      )}
                    </p>
                    <p className="mt-0.5 text-[13px] text-[var(--txt2)]">
                      {[
                        used === 0
                          ? "Not used yet"
                          : c.max_redemptions
                            ? `Used ${used} of ${c.max_redemptions} times`
                            : `Used ${used} time${used === 1 ? "" : "s"}`,
                        used === 0 && c.max_redemptions && `${c.max_redemptions} total`,
                        c.is_first_order_only && "once per customer",
                        c.min_file_count > 1 && `${c.min_file_count} files or more`,
                        c.expires_at && `until ${formatDate(c.expires_at)}`,
                        c.description,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    {running && isFree(c) && c.max_redemptions === null && (
                      <p className="mt-1 text-[13px] font-medium text-[#C2410C]">
                        Anyone with this code gets a free order.
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 md:mt-0 md:flex-shrink-0">
                    {running && (
                      <>
                        <button type="button" onClick={() => copy(c.code)} className={BTN}>
                          Copy code
                        </button>
                        <button
                          type="button"
                          aria-expanded={sending === c.id}
                          onClick={() => {
                            setClientId("");
                            setSending(sending === c.id ? null : c.id);
                          }}
                          className={BTN}
                        >
                          Send
                        </button>
                      </>
                    )}
                    {(running || c.status !== "active") && (
                      <button
                        type="button"
                        disabled={busy === c.id}
                        onClick={() => setRunning(c, !running)}
                        aria-label={`Turn ${c.code} ${running ? "off" : "on"}`}
                        className={running ? BTN_QUIET : BTN}
                      >
                        {running ? "Turn off" : "Turn on"}
                      </button>
                    )}
                  </div>
                </div>

                {sending === c.id && (
                  <form
                    onSubmit={(e) => send(e, c)}
                    className="mt-3 border-t border-[var(--border)] pt-3"
                  >
                    <label
                      htmlFor="coupon-client"
                      className="mb-1.5 block text-[13px] text-[var(--txt2)]"
                    >
                      The customer gets their own code, good for one order, as a message in their
                      account.
                    </label>
                    <div className="flex gap-2">
                      <select
                        id="coupon-client"
                        required
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        className="input min-w-0 flex-1"
                      >
                        <option value="">Choose a customer</option>
                        {clients.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                            {x.email && x.email !== x.name ? `, ${x.email}` : ""}
                          </option>
                        ))}
                      </select>
                      <button type="submit" disabled={busy === c.id} className={BTN_PRIMARY}>
                        {busy === c.id ? "Sending" : "Send code"}
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

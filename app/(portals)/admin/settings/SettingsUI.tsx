"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Panel } from "@/components/portals/Dash";
import { BTN, BTN_PRIMARY, FilterTabs, Tag } from "@/components/portals/ListTools";
import { Field, INPUT } from "@/components/portals/FormParts";

const TABS = [
  { key: "account", label: "Account" },
  { key: "payments", label: "Payments" },
  { key: "emails", label: "Emails" },
];

/**
 * Every email the site sends by itself, by who gets it. Each line has a caller
 * in app/api or lib/payments: change both together. The customer gets nothing
 * when a designer is assigned.
 */
const EMAILS: { to: string; list: [string, string][] }[] = [
  {
    to: "To the customer",
    list: [
      ["Welcome", "When they open an account"],
      ["Request received", "After the contact or upload form"],
      ["Order received", "When the order is made"],
      ["New message", "When you write about their order"],
      ["Files ready", "At delivery, with the invoice if it is unpaid"],
      ["Files and receipt", "When a delivered order is paid"],
      ["Order cancelled", "When you cancel the order"],
      ["Plans and credits", "When asked for, paid or cancelled"],
    ],
  },
  {
    to: "To the designer",
    list: [
      ["New task", "When you give them an order"],
      ["Changes needed", "When you send the design back"],
      ["Deadline close", "Two hours before, if timed jobs are on"],
    ],
  },
  {
    to: "To you",
    list: [
      ["New order", "When a customer orders"],
      ["Changes requested", "When a customer asks for changes"],
    ],
  },
];

interface Props {
  user: { id: string; full_name?: string | null; email?: string | null };
  sender?: { from?: string; replyTo?: string };
  paypalEnv?: {
    live?: boolean;
    ready?: boolean;
    link?: string | null;
    webhook?: boolean;
    manual?: boolean;
  };
  startTab?: string;
}

function Row({ name, on, children }: { name: string; on: boolean; children: ReactNode }) {
  return (
    <li className="px-4 py-3.5 sm:px-5">
      <p className="flex items-center gap-2 text-[15px] font-semibold text-[var(--txt)]">
        {name} <Tag tone={on ? "green" : "gray"}>{on ? "On" : "Off"}</Tag>
      </p>
      <div className="mt-1 text-sm leading-relaxed text-[var(--txt2)]">{children}</div>
    </li>
  );
}

/**
 * Only settings that do something live here. Company details, turnaround hours,
 * per-role access switches and the maintenance switch were removed: they saved
 * a value that no page or API ever read, so switching one off changed nothing.
 */
export function AdminSettingsUI({ user, sender, paypalEnv, startTab }: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [tab, setTab] = useState(TABS.some((t) => t.key === startTab) ? startTab! : "account");
  const [name, setName] = useState(user.full_name ?? "");
  const [nameBusy, setNameBusy] = useState(false);
  const [pw, setPw] = useState({ next: "", confirm: "" });
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  function openTab(key: string) {
    setTab(key);
    // Reloading or sharing the address opens the same tab.
    window.history.replaceState(null, "", `?tab=${key}`);
  }

  async function saveName() {
    setNameBusy(true);
    try {
      // A blocked update returns no error and no rows, so ask for the row back.
      const { data, error } = await supabase
        .from("users")
        .update({ full_name: name.trim() } as never)
        .eq("id", user.id)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Name was not saved");
      toast.success("Name saved");
      router.refresh();
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Could not save your name");
    } finally {
      setNameBusy(false);
    }
  }

  async function changePassword() {
    if (pw.next !== pw.confirm) {
      toast.error("Passwords do not match");
      return;
    }
    setPwBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw.next });
      if (error) throw error;
      setPw({ next: "", confirm: "" });
      setShowPw(false);
      toast.success("Password changed");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Could not change the password");
    } finally {
      setPwBusy(false);
    }
  }

  const paypalOn = Boolean(paypalEnv?.ready || paypalEnv?.link);

  return (
    <div className="portal-content">
      <div className="mx-auto max-w-[1000px]">
        <FilterTabs label="Settings" tabs={TABS} value={tab} onChange={openTab} />

        {tab === "account" && (
          <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
            <Panel title="Your details">
              <form
                className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveName();
                }}
              >
                <Field label="Name">
                  <input
                    className={INPUT}
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <div>
                  <p className="text-[13px] font-medium text-[var(--txt)]">
                    Email you sign in with
                  </p>
                  <p className="mt-1 text-sm text-[var(--txt2)] [overflow-wrap:anywhere]">
                    {user.email}
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={nameBusy || !name.trim() || name.trim() === (user.full_name ?? "")}
                  className={BTN_PRIMARY}
                >
                  {nameBusy ? "Saving…" : "Save name"}
                </button>
              </form>
            </Panel>

            <Panel title="Change password">
              <form
                className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  changePassword();
                }}
              >
                {/* Tells a password manager which account this belongs to. */}
                <input
                  type="text"
                  autoComplete="username"
                  value={user.email ?? ""}
                  readOnly
                  hidden
                />
                <Field label="New password" hint="At least 8 characters">
                  <input
                    className={INPUT}
                    type={showPw ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={pw.next}
                    onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))}
                  />
                </Field>
                <Field label="New password again">
                  <input
                    className={INPUT}
                    type={showPw ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={pw.confirm}
                    onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))}
                  />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button type="submit" disabled={pwBusy} className={BTN_PRIMARY}>
                    {pwBusy ? "Saving…" : "Change password"}
                  </button>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-[var(--txt2)]">
                    <input
                      type="checkbox"
                      checked={showPw}
                      onChange={(e) => setShowPw(e.target.checked)}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                    Show password
                  </label>
                </div>
              </form>
            </Panel>
          </div>
        )}

        {tab === "payments" && (
          <Panel title="How customers pay" className="mt-4">
            <ul className="divide-y divide-[var(--border)]">
              <Row name="PayPal" on={paypalOn}>
                {paypalEnv?.ready ? (
                  <>
                    {paypalEnv.live
                      ? "Real payments, confirmed by PayPal."
                      : "Test mode. No real money is taken."}
                    {!paypalEnv.webhook && " Refunds do not update by themselves."}
                  </>
                ) : paypalEnv?.link ? (
                  <>
                    Customers open your link and pay. You check PayPal, then press Record payment on
                    the invoice.
                    <span className="mt-1 block text-[var(--txt)] [overflow-wrap:anywhere]">
                      {paypalEnv.link}
                    </span>
                  </>
                ) : (
                  "Add your PayPal link so customers can pay."
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/admin/subscriptions" className={BTN}>
                    {paypalEnv?.link ? "Change link" : "Add link"}
                  </Link>
                  {paypalEnv?.link && (
                    <a href={paypalEnv.link} target="_blank" rel="noreferrer" className={BTN}>
                      Open link
                    </a>
                  )}
                </div>
              </Row>
              <Row name="Bank transfer" on={Boolean(paypalEnv?.manual)}>
                {paypalEnv?.manual
                  ? "Your bank details show on unpaid invoices."
                  : "Customers do not see any bank details. They are added in the hosting settings, as MANUAL_PAYMENT_DETAILS."}
              </Row>
            </ul>
          </Panel>
        )}

        {tab === "emails" && (
          <div className="mt-4 space-y-4">
            <Panel title="Your addresses">
              <dl className="grid gap-4 px-4 pb-4 text-sm sm:grid-cols-2 sm:px-5 sm:pb-5">
                {[
                  ["Emails come from", sender?.from],
                  ["Replies go to", sender?.replyTo],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[13px] text-[var(--txt2)]">{label}</dt>
                    <dd className="mt-0.5 font-medium text-[var(--txt)] [overflow-wrap:anywhere]">
                      {value || "Not set"}
                    </dd>
                  </div>
                ))}
              </dl>
            </Panel>
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
              {[EMAILS.slice(0, 1), EMAILS.slice(1)].map((column, i) => (
                <div key={i} className="space-y-4">
                  {column.map((group) => (
                    <Panel key={group.to} title={group.to}>
                      <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                        {group.list.map(([what, when]) => (
                          <li key={what} className="px-4 py-2.5 text-sm sm:px-5">
                            <span className="block font-semibold text-[var(--txt)]">{what}</span>
                            <span className="text-[13px] text-[var(--txt2)]">{when}</span>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

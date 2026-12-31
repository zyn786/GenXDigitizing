"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Panel } from "@/components/portals/Dash";
import { BTN_PRIMARY, FilterTabs } from "@/components/portals/ListTools";

const INPUT =
  "min-h-[44px] w-full rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-3 text-sm text-[var(--txt)] disabled:bg-[var(--elevated)] disabled:text-[var(--txt2)]";

const TABS = [
  { key: "account", label: "Account" },
  { key: "payments", label: "Payments" },
  { key: "emails", label: "Emails" },
];

/** Each one has a caller in app/api or lib/payments. Keep it that way. */
const EMAILS: [string, string][] = [
  ["Welcome", "To a new customer"],
  ["Request received", "To anyone who uses the contact or upload form"],
  ["Order confirmed", "To the customer when they order"],
  ["Designer assigned", "To the customer"],
  ["New task", "To the designer"],
  ["Deadline close", "To the designer, two hours before the order is due"],
  ["Changes requested", "To you and the designer"],
  ["Order delivered", "To the customer, with a review request"],
  ["Payment due", "To the customer at delivery, if unpaid"],
  ["Payment confirmed", "To the customer once paid"],
];

interface Props {
  user: { id: string; full_name?: string | null; email?: string | null };
  sender?: { from?: string; replyTo?: string };
  payoneerEnv?: { secretConfigured?: boolean };
  paypalEnv?: {
    live?: boolean;
    ready?: boolean;
    link?: string | null;
    webhook?: boolean;
    manual?: boolean;
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-[var(--txt)]">{label}</span>
      {children}
    </label>
  );
}

function Rows({ rows }: { rows: { name: string; value: string; ok?: boolean }[] }) {
  return (
    <ul className="divide-y divide-[var(--border)]">
      {rows.map((r) => (
        <li
          key={r.name}
          className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm sm:px-5"
        >
          <span className="font-semibold text-[var(--txt)]">{r.name}</span>
          <span
            className={
              r.ok === undefined
                ? "text-[var(--txt2)] [overflow-wrap:anywhere]"
                : r.ok
                  ? "text-[#15803D] [overflow-wrap:anywhere]"
                  : "text-[#C2410C] [overflow-wrap:anywhere]"
            }
          >
            {r.value}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Only settings that do something live here. Company details, turnaround hours,
 * per-role access switches and the maintenance switch were removed: they saved
 * a value that no page or API ever read, so switching one off changed nothing.
 */
export function AdminSettingsUI({ user, sender, payoneerEnv, paypalEnv }: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [tab, setTab] = useState("account");
  const [name, setName] = useState(user.full_name ?? "");
  const [nameBusy, setNameBusy] = useState(false);
  const [pw, setPw] = useState({ next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);

  async function saveName() {
    const full_name = name.trim();
    if (!full_name) {
      toast.error("Enter your name");
      return;
    }
    setNameBusy(true);
    try {
      // A blocked update returns no error and no rows, so ask for the row back.
      const { data, error } = await supabase
        .from("users")
        .update({ full_name } as never)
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
    if (pw.next.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (pw.next !== pw.confirm) {
      toast.error("Passwords do not match");
      return;
    }
    setPwBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw.next });
      if (error) throw error;
      setPw({ next: "", confirm: "" });
      toast.success("Password updated");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Could not update password");
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div className="portal-content">
      <div className="mx-auto max-w-[760px]">
        <FilterTabs label="Settings" tabs={TABS} value={tab} onChange={setTab} />

        {tab === "account" && (
          <div className="mt-5 space-y-5">
            <Panel title="Your details">
              <form
                className="space-y-4 p-4 sm:p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveName();
                }}
              >
                <Field label="Name">
                  <input
                    className={INPUT}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field label="Email">
                  <input className={INPUT} value={user.email ?? ""} disabled />
                </Field>
                <button type="submit" disabled={nameBusy} className={BTN_PRIMARY}>
                  {nameBusy ? "Saving…" : "Save name"}
                </button>
              </form>
            </Panel>

            <Panel title="Change password">
              <form
                className="space-y-4 p-4 sm:p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  changePassword();
                }}
              >
                <Field label="New password, at least 8 characters">
                  <input
                    className={INPUT}
                    type="password"
                    autoComplete="new-password"
                    value={pw.next}
                    onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))}
                  />
                </Field>
                <Field label="New password again">
                  <input
                    className={INPUT}
                    type="password"
                    autoComplete="new-password"
                    value={pw.confirm}
                    onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))}
                  />
                </Field>
                <button type="submit" disabled={pwBusy} className={BTN_PRIMARY}>
                  {pwBusy ? "Saving…" : "Change password"}
                </button>
              </form>
            </Panel>
          </div>
        )}

        {tab === "payments" && (
          <div className="mt-5">
            <Panel title="How customers pay">
              <Rows
                rows={[
                  {
                    name: "PayPal",
                    value: paypalEnv?.ready
                      ? paypalEnv.live
                        ? "On, taking real payments"
                        : "On, test mode"
                      : paypalEnv?.link
                        ? `Payment link, confirmed by you: ${paypalEnv.link}`
                        : "Off: PAYPAL_PAYMENT_LINK is not a PayPal link",
                    ok: Boolean(paypalEnv?.ready || paypalEnv?.link),
                  },
                  ...(paypalEnv?.ready
                    ? [
                        {
                          name: "PayPal updates",
                          value: paypalEnv.webhook
                            ? "On"
                            : "Off: refunds and held payments will not update",
                          ok: Boolean(paypalEnv.webhook),
                        },
                      ]
                    : []),
                  {
                    name: "Bank transfer details",
                    value: paypalEnv?.manual
                      ? "Shown to customers with an unpaid invoice"
                      : "Off: MANUAL_PAYMENT_DETAILS is not set",
                    ok: Boolean(paypalEnv?.manual),
                  },
                  {
                    name: "Payoneer",
                    value: payoneerEnv?.secretConfigured
                      ? "Paid invoices update by themselves"
                      : "Pay links only: record these payments yourself",
                    ok: payoneerEnv?.secretConfigured || undefined,
                  },
                ]}
              />
              <p className="border-t border-[var(--border)] px-4 py-3 text-[13px] text-[var(--txt2)] sm:px-5">
                These are set where the site is hosted. The steps are in docs/PAYMENTS.md.
              </p>
            </Panel>
          </div>
        )}

        {tab === "emails" && (
          <div className="mt-5 space-y-5">
            <Panel title="Sender">
              <Rows
                rows={[
                  { name: "Sent from", value: sender?.from ?? "Not set" },
                  { name: "Replies go to", value: sender?.replyTo ?? "Not set" },
                ]}
              />
            </Panel>
            <Panel title="Emails sent automatically">
              <Rows rows={EMAILS.map(([n, value]) => ({ name: n, value }))} />
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}

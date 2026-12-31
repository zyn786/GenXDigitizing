// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Panel } from "@/components/portals/Dash";
import { BTN_PRIMARY, BTN_QUIET, EmptyNote } from "@/components/portals/ListTools";
import { isMissingColumn } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const CATEGORY: Record<string, string> = {
  digitizing: "Embroidery digitizing",
  vector: "Vector redraw",
  sewout: "Patch design",
};

/** Kept as typed text, so a box can be emptied before a new number goes in. */
type Draft = { price: string; credits: string };
const saved = (t): Draft => ({
  price: String(Number(t.price)),
  credits: t.credit_cost == null ? "" : String(t.credit_cost),
});

export function AdminPricingUI({ tiers }: { tiers: any[] }) {
  const router = useRouter();
  const [, startTx] = useTransition();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);

  const draftOf = (t): Draft => drafts[t.id] ?? saved(t);
  const isChanged = (t) => {
    const a = draftOf(t);
    const b = saved(t);
    return Number(a.price) !== Number(b.price) || !a.price || a.credits !== b.credits;
  };
  const changed = tiers.filter(isChanged);
  const edit = (t, part: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [t.id]: { ...draftOf(t), ...part } }));

  const groups = new Map<string, any[]>();
  for (const t of tiers) groups.set(t.category, [...(groups.get(t.category) ?? []), t]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (changed.length === 0) return;
    setSaving(true);
    const db = createClient();
    const results = await Promise.all(
      changed.map(async (t) => {
        const draft = draftOf(t);
        const { data, error } = await db
          .from("service_tiers")
          .update({
            price: Number(draft.price),
            // Empty means NULL: the plan's own credit cost applies.
            credit_cost: draft.credits ? Number(draft.credits) : null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", t.id)
          .select("id");
        // A refused update returns no error and no rows.
        return { tier: t, error, ok: !error && Boolean(data?.length) };
      })
    );
    setSaving(false);

    const failed = results.filter((r) => !r.ok);
    for (const { tier, error } of failed) {
      toast.error(
        isMissingColumn(error)
          ? "Credits need database migration 056. The price was not saved either."
          : error?.code === "23514"
            ? `${tier.label}: credits must be 1 or more, or empty.`
            : `${tier.label} was not saved. Try again.`
      );
    }
    if (failed.length < results.length) {
      const count = results.length - failed.length;
      toast.success(count === 1 ? "Price saved" : `${count} prices saved`);
      startTx(() => router.refresh());
    }
  }

  if (tiers.length === 0) {
    return (
      <div className="portal-content" style={{ background: "var(--bg)" }}>
        <EmptyNote title="No prices found" body="Refresh the page to try again." />
      </div>
    );
  }

  return (
    <form onSubmit={save} className="portal-content" style={{ background: "var(--bg)" }}>
      <p className="mb-4 text-sm text-[var(--txt2)]">
        Credits are what a design costs on a monthly plan. Leave them empty to use the plan&apos;s
        own amount.
      </p>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {[...groups].map(([category, list]) => (
          <Panel key={category} title={CATEGORY[category] ?? category}>
            <ul>
              {list.map((t) => {
                const draft = draftOf(t);
                return (
                  <li
                    key={t.id}
                    className={cn(
                      "flex items-end gap-3 border-t border-[var(--border)] px-4 py-3 transition-colors sm:px-5",
                      isChanged(t) && "bg-[#EFF4FF]"
                    )}
                  >
                    <div className="min-w-0 flex-1 self-center">
                      <p className="text-[15px] font-semibold leading-snug text-[var(--txt)]">
                        {t.label}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[var(--txt2)]">
                        {[t.size_desc, t.est_hours].filter(Boolean).join(", ")}
                      </p>
                    </div>
                    <label className="w-[92px] flex-shrink-0 text-[12.5px] text-[var(--txt2)] sm:w-[104px]">
                      Price
                      <span className="relative mt-1 block">
                        <span
                          aria-hidden="true"
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-sm"
                        >
                          $
                        </span>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          aria-label={`Price of ${t.label}`}
                          value={draft.price}
                          onChange={(e) => edit(t, { price: e.target.value })}
                          className="input num w-full !pl-7 !pr-2 font-bold"
                        />
                      </span>
                    </label>
                    <label className="w-[64px] flex-shrink-0 text-[12.5px] text-[var(--txt2)] sm:w-[76px]">
                      Credits
                      <input
                        inputMode="numeric"
                        placeholder="Plan"
                        aria-label={`Credits for ${t.label}`}
                        value={draft.credits}
                        onChange={(e) => edit(t, { credits: e.target.value.replace(/\D/g, "") })}
                        className="input num mt-1 w-full !px-2 text-center font-bold placeholder:font-normal"
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))}
      </div>

      {changed.length > 0 && (
        <div className="sticky bottom-3 z-20 mt-5 flex items-center justify-between gap-3 rounded-xl border border-[var(--border2)] bg-[var(--surface)] py-2.5 pl-4 pr-2.5 shadow-lg">
          <p className="text-sm font-medium text-[var(--txt)]">{changed.length} not saved</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setDrafts({})} className={BTN_QUIET}>
              Undo
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? "Saving" : "Save prices"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

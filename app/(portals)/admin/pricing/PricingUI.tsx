// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { isMissingColumn } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/client";
import { Save } from "lucide-react";

const CARD_COLORS = [
  {
    bg: "#3B82F6",
    bgSoft: "rgba(59,130,246,0.08)",
    border: "rgba(59,130,246,0.25)",
    icon: "#2563EB",
    text: "#1D4ED8",
  },
  {
    bg: "#10B981",
    bgSoft: "rgba(16,185,129,0.08)",
    border: "rgba(16,185,129,0.25)",
    icon: "#059669",
    text: "#047857",
  },
  {
    bg: "#F97316",
    bgSoft: "rgba(249,115,22,0.08)",
    border: "rgba(249,115,22,0.25)",
    icon: "#EA580C",
    text: "#C2410C",
  },
  {
    bg: "#06B6D4",
    bgSoft: "rgba(6,182,212,0.08)",
    border: "rgba(6,182,212,0.25)",
    icon: "#0891B2",
    text: "#0E7490",
  },
  {
    bg: "#8B5CF6",
    bgSoft: "rgba(139,92,246,0.08)",
    border: "rgba(139,92,246,0.25)",
    icon: "#7C3AED",
    text: "#6D28D9",
  },
  {
    bg: "#EC4899",
    bgSoft: "rgba(236,72,153,0.08)",
    border: "rgba(236,72,153,0.25)",
    icon: "#DB2777",
    text: "#BE185D",
  },
];

const txt = "var(--txt)",
  txt2 = "var(--txt2)",
  txt3 = "var(--txt3)";
const clr = CARD_COLORS;

const CAT_META: Record<string, { emoji: string; label: string; ci: number }> = {
  digitizing: { emoji: "🧵", label: "Embroidery Digitizing", ci: 4 },
  vector: { emoji: "✏️", label: "Vector Redraw", ci: 3 },
  sewout: { emoji: "🏷️", label: "Patch Design", ci: 1 },
};

export function AdminPricingUI({ tiers }: { tiers: any[] }) {
  const router = useRouter();
  const supabase = createClient();
  const [, startTx] = useTransition();

  const [prices, setPrices] = useState<Record<string, number>>(
    Object.fromEntries(tiers.map((t) => [t.id, Number(t.price)]))
  );

  /**
   * Credits charged per design at each tier.
   *
   * Held as strings so the field can be cleared. An empty value means NULL,
   * which is the real default: the tier defers to the plan's own credit cost
   * (getCreditCost in lib/plans.ts). The application has read this column since
   * it was written, but no migration created it — so every tier was silently
   * falling back, and a per-tier price could not be set anywhere.
   */
  const [creditCosts, setCreditCosts] = useState<Record<string, string>>(
    Object.fromEntries(tiers.map((t) => [t.id, t.credit_cost == null ? "" : String(t.credit_cost)]))
  );
  const [saving, setSaving] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Set<string>>(new Set());

  const grouped: Record<string, any[]> = {};
  for (const t of tiers) {
    grouped[t.category] = grouped[t.category] ?? [];
    grouped[t.category].push(t);
  }

  function handleChange(id: string, val: string) {
    const n = parseFloat(val);
    if (isNaN(n)) {
      return;
    }
    setPrices((p) => ({ ...p, [id]: n }));
    setDirty((d) => new Set(d).add(id));
  }

  function handleCreditChange(id: string, val: string) {
    // Digits only. An empty string is a deliberate "no override".
    setCreditCosts((c) => ({ ...c, [id]: val.replace(/[^\d]/g, "") }));
    setDirty((d) => new Set(d).add(id));
  }

  /** Blank -> NULL (defer to the plan). A number -> that many credits. */
  function creditCostFor(id: string): number | null {
    const raw = (creditCosts[id] ?? "").trim();
    if (!raw) return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n >= 1 ? n : null;
  }

  async function saveTier(id: string) {
    setSaving(id);
    try {
      const { data, error } = await supabase
        .from("service_tiers")
        .update({
          price: prices[id],
          credit_cost: creditCostFor(id),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("id");
      if (error) {
        // The CHECK constraint rejects 0 or a negative rather than storing a
        // value that getCreditCost would silently ignore.
        toast.error(
          isMissingColumn(error)
            ? "Credits need a database migration that has not been applied yet (056). The price was not saved either — run it first."
            : error.code === "23514"
              ? "Credits must be a whole number of 1 or more (or blank to use the plan default)"
              : "Failed to save price"
        );
        return;
      }
      // RLS denied updates return no error and no rows — treat as failure,
      // otherwise the success toast lies about "applies instantly".
      if (!data || data.length === 0) {
        toast.error("Price was not saved — your account lacks write permission on service_tiers");
        return;
      }
      toast.success("Price saved!");
      setDirty((d) => {
        const n = new Set(d);
        n.delete(id);
        return n;
      });
      startTx(() => router.refresh());
    } finally {
      setSaving(null);
    }
  }

  async function saveAll() {
    const dirtyIds = Array.from(dirty);
    if (dirtyIds.length === 0) {
      toast("No changes to save");
      return;
    }
    setSaving("all");
    try {
      for (const id of dirtyIds) {
        const { data, error } = await supabase
          .from("service_tiers")
          .update({
            price: prices[id],
            credit_cost: creditCostFor(id),
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .select("id");
        if (error) {
          // Report which one failed rather than claiming a clean sweep.
          toast.error(
            isMissingColumn(error)
              ? "Credits need migration 056, which has not been applied. Nothing was saved."
              : error.code === "23514"
                ? `Credits for ${id} must be 1 or more, or blank for the plan default`
                : `Failed to save ${id}`
          );
          return;
        }
        // RLS-denied updates return no error and no rows — report, don't lie.
        if (!data || data.length === 0) {
          toast.error(`${id} was not saved — no write permission on service_tiers`);
          return;
        }
      }
      toast.success(`${dirtyIds.length} price${dirtyIds.length > 1 ? "s" : ""} saved!`);
      setDirty(new Set());
      startTx(() => router.refresh());
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <p className="mb-4 text-sm text-[var(--txt2)]">
        New prices show on the site as soon as you save. Leave credits empty to use the plan&apos;s
        own amount.
      </p>

      {/* Category sections */}
      <div className="flex flex-col gap-4">
        {Object.entries(grouped).map(([cat, catTiers]) => {
          const meta = CAT_META[cat] ?? { emoji: "📋", label: cat, ci: 0 };
          const mc = clr[meta.ci];
          return (
            <div
              key={cat}
              className="overflow-hidden rounded-2xl border"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              {/* Category header */}
              <div className="flex items-center border-b border-[var(--border)] px-4 py-3 sm:px-5">
                <h2 className="flex-1 font-syne text-[15px] font-bold text-[var(--txt)]">
                  {meta.label}
                </h2>
                <span className="w-[104px] text-[13px] text-[var(--txt2)]">Price</span>
                <span className="w-[80px] text-[13px] text-[var(--txt2)]">Credits</span>
              </div>

              {/* Tier rows */}
              <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                {catTiers.map((t) => {
                  const isDirty = dirty.has(t.id);
                  const isSaving = saving === t.id || saving === "all";
                  return (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors sm:px-5"
                      style={{ background: isDirty ? mc.bgSoft : "transparent" }}
                    >
                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold" style={{ color: txt }}>
                            {t.label}
                          </span>
                          {t.is_big_design && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[12px] font-medium"
                              style={{ background: clr[2].bgSoft, color: clr[2].text }}
                            >
                              Big Design
                            </span>
                          )}
                        </div>
                        <div
                          className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px]"
                          style={{ color: txt2 }}
                        >
                          {[t.size_desc, t.est_hours, t.is_big_design && "about 12 hours"]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </div>

                      {/* Price editor */}
                      <div className="flex items-center gap-2 sm:gap-3">
                        <div
                          className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5"
                          style={{
                            background: "var(--elevated)",
                            borderColor: isDirty ? mc.border : "var(--border2)",
                          }}
                        >
                          <span className="text-sm text-[var(--txt2)]">$</span>
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            aria-label={`Price for ${t.label}`}
                            value={prices[t.id] ?? t.price}
                            onChange={(e) => handleChange(t.id, e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && saveTier(t.id)}
                            className="w-[60px] border-none bg-transparent text-center text-[15px] font-bold text-[var(--txt)] outline-none"
                          />
                        </div>

                        {/* Credits per design at this tier. Blank is the real
                            default and means "use the plan's own cost" — say so
                            rather than leaving an empty box that looks unfilled. */}
                        <div
                          className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5"
                          title="Credits charged per design at this tier. Leave blank to use the plan's default."
                          style={{
                            background: "var(--elevated)",
                            borderColor: isDirty ? mc.border : "var(--border2)",
                          }}
                        >
                          <input
                            inputMode="numeric"
                            placeholder="plan"
                            value={creditCosts[t.id] ?? ""}
                            onChange={(e) => handleCreditChange(t.id, e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && saveTier(t.id)}
                            className="w-[46px] border-none bg-transparent text-center text-[14px] font-bold outline-none placeholder:text-[12px] placeholder:font-normal sm:w-[52px]"
                            style={{ color: txt }}
                            aria-label={`Credits per design for ${t.label}`}
                          />
                        </div>

                        {isDirty && (
                          <button
                            onClick={() => saveTier(t.id)}
                            disabled={isSaving}
                            className="cursor-pointer rounded-xl border-none px-3 py-1.5 text-[12px] font-semibold text-white transition-all active:scale-95"
                            style={{ background: "#2563EB", opacity: isSaving ? 0.6 : 1 }}
                          >
                            {isSaving ? "…" : "Save"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Save all — sticky */}
      {dirty.size > 0 && (
        <div className="sticky bottom-4 z-20 mt-6 flex justify-center">
          <button
            onClick={saveAll}
            disabled={saving === "all"}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border-none px-6 py-3 text-sm font-bold text-white transition-all active:scale-95 sm:px-8"
            style={{ background: "#2563EB" }}
          >
            <Save size={14} />
            {saving === "all"
              ? "Saving…"
              : `Save All ${dirty.size} Change${dirty.size > 1 ? "s" : ""}`}
          </button>
        </div>
      )}
    </div>
  );
}

// @ts-nocheck
"use client";
import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { StatRow } from "@/components/portals/Dash";
import { EmptyNote, FilterTabs } from "@/components/portals/ListTools";

const txt = "var(--txt)";
const txt2 = "var(--txt2)";
const txt3 = "var(--txt3)";

const SPECIALTIES_OPTIONS = [
  "Cap Logo",
  "Left Chest",
  "3D Puff",
  "Jacket Back",
  "Full Back",
  "Sleeve",
  "Patches",
  "Vector Art",
  "Sewout",
  "Complex Designs",
];

export function DesignerSettingsUI({ user, profile }: any) {
  const supabase = createClient();
  const [section, setSection] = useState<"profile" | "performance">("profile");
  const [fullName, setFullName] = useState(user.full_name ?? "");
  const [specialties, setSpecialties] = useState<string[]>(profile?.specialties ?? []);
  const [saving, setSaving] = useState(false);

  function toggleSpecialty(s: string) {
    setSpecialties((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  async function save() {
    setSaving(true);
    try {
      const { error: nameErr } = await supabase
        .from("users")
        .update({ full_name: fullName } as any)
        .eq("id", user.id);
      if (nameErr) {
        toast.error("Failed: " + nameErr.message);
        return;
      }

      if (profile) {
        const { error: profErr } = await supabase
          .from("designers")
          .update({ specialties } as any)
          .eq("user_id", user.id);
        if (profErr) {
          toast.error("Failed: " + profErr.message);
          return;
        }
      }
      toast.success("Settings saved!");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="flex-1 overflow-y-auto px-3 py-4 sm:px-4 sm:py-5 md:px-6"
      style={{ maxWidth: 900, margin: "0 auto", width: "100%" }}
    >
      <div className="mb-4">
        <FilterTabs
          label="Settings section"
          value={section}
          onChange={(k) => setSection(k as "profile" | "performance")}
          tabs={[
            { key: "profile", label: "Profile" },
            { key: "performance", label: "My numbers" },
          ]}
        />
      </div>

      {/* ── Profile section ── */}
      {section === "profile" && (
        <div
          className="mb-5 rounded-xl p-4 sm:p-6"
          style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
        >
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] font-semibold" style={{ color: txt3 }}>
                Full Name
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl px-4 py-2.5 text-[13px] outline-none transition-all"
                style={{
                  background: "var(--elevated)",
                  border: "1.5px solid var(--border2)",
                  color: txt,
                  fontFamily: "Inter, sans-serif",
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = "#2563EB";
                  e.target.style.boxShadow = "0 0 0 3px rgba(37,99,235,0.10)";
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = "var(--border2)";
                  e.target.style.boxShadow = "none";
                }}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-semibold" style={{ color: txt3 }}>
                Email
              </label>
              <input
                value={user.email}
                disabled
                className="w-full rounded-xl px-4 py-2.5 text-[13px] opacity-60 outline-none"
                style={{
                  background: "var(--elevated)",
                  border: "1.5px solid var(--border2)",
                  color: txt3,
                  fontFamily: "Inter, sans-serif",
                }}
              />
            </div>

            <div>
              <label className="mb-2 block text-[12px] font-semibold" style={{ color: txt3 }}>
                Specialties
              </label>
              <div className="flex flex-wrap gap-2">
                {SPECIALTIES_OPTIONS.map((s) => {
                  const active = specialties.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSpecialty(s)}
                      className="cursor-pointer rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-all active:scale-95"
                      style={{
                        background: active ? "rgba(37,99,235,0.12)" : "var(--elevated)",
                        color: active ? "#2563EB" : txt3,
                        border: `1.5px solid ${active ? "rgba(37,99,235,0.35)" : "var(--border2)"}`,
                      }}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            onClick={save}
            disabled={saving}
            className="mt-5 w-full cursor-pointer rounded-xl border-none py-3 text-[13px] font-semibold text-white transition-all active:scale-[0.98]"
            style={{
              background: saving ? "#2563EB" : "#2563EB",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      )}

      {section === "performance" &&
        (profile ? (
          <>
            <StatRow
              stats={[
                { label: "Completed", value: String(profile.completed_orders ?? 0) },
                {
                  label: "Rating",
                  value:
                    Number(profile.avg_rating) > 0 ? Number(profile.avg_rating).toFixed(1) : "—",
                },
                {
                  label: "Average time",
                  value: profile.avg_turnaround_h
                    ? `${Number(profile.avg_turnaround_h).toFixed(1)}h`
                    : "—",
                },
                {
                  label: "Sent back",
                  value: profile.revision_rate
                    ? `${Number(profile.revision_rate).toFixed(1)}%`
                    : "—",
                },
              ]}
            />
            <p className="mt-3 text-[13px] text-[var(--txt2)]">
              Clients can ask for changes free of charge. That does not count against you.
            </p>
          </>
        ) : (
          <EmptyNote title="No numbers yet" body="They appear after your first finished order." />
        ))}
    </div>
  );
}

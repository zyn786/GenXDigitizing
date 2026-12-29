"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

const label = "mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-[var(--txt3)]";
const field =
  "w-full rounded-[9px] border border-[var(--border2)] bg-[var(--elevated)] px-3 py-2 text-[13px] text-[var(--txt)] outline-none focus:border-[#2563EB]";

/**
 * The CRM settings page used to render a "Save Changes" button with no handler
 * and an editable email that could never be saved. Name is the only field a CRM
 * agent can change on their own row (RLS users_update: id = auth.uid()); email
 * is the sign-in identity, so it is shown read-only.
 */
export function CRMProfileForm({
  userId,
  initialName,
  email,
  roleLabel,
}: {
  userId: string;
  initialName: string;
  email: string;
  roleLabel: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();
  const dirty = trimmed !== initialName.trim();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed) {
      toast.error("Name can't be empty");
      return;
    }
    setSaving(true);
    try {
      // users is missing from the generated DB types (same cast as the designer settings).
      const db = createClient() as any;
      const { error } = await db.from("users").update({ full_name: trimmed }).eq("id", userId);
      if (error) {
        toast.error("Couldn't save: " + error.message);
        return;
      }
      toast.success("Profile saved");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div>
        <label htmlFor="crm-name" className={label}>
          Full name
        </label>
        <input
          id="crm-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          autoComplete="name"
          className={field}
        />
      </div>
      <div>
        <span className={label}>Email</span>
        <div className="rounded-[9px] border border-[var(--border)] bg-[var(--elevated)] px-3 py-2 text-[13px] text-[var(--txt2)]">
          {email || "—"}
        </div>
        <p className="mt-1 text-[11px] text-[var(--txt3)]">
          This is your sign-in email. Ask an admin to change it.
        </p>
      </div>
      <div>
        <span className={label}>Role</span>
        <div className="rounded-[9px] border border-[var(--border)] bg-[var(--elevated)] px-3 py-2 text-[13px] text-[var(--txt2)]">
          {roleLabel}
        </div>
      </div>
      <button
        type="submit"
        disabled={!dirty || saving}
        className="rounded-[9px] bg-[#2563EB] px-[18px] py-[9px] text-[13px] font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}

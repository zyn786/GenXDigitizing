"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BTN } from "@/components/portals/ListTools";
import { formatDate } from "@/lib/utils";

export interface FailedEmail {
  id: string;
  to_email: string;
  subject: string;
  error: string;
  created_at: string;
}

/** Emails that never reached the customer. Nothing shows when there are none. */
export function FailedEmails({ failures }: { failures: FailedEmail[] }) {
  const [done, setDone] = useState<string[]>([]);
  const open = failures.filter((f) => !done.includes(f.id));
  if (open.length === 0) return null;

  async function markDone(id: string) {
    const res = await fetch("/api/admin/email/failures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    if (res?.ok) setDone((d) => [...d, id]);
    else toast.error("Could not update it. Try again.");
  }

  return (
    <details className="mx-4 mt-4 overflow-hidden rounded-xl border border-[#FECACA] bg-[var(--surface)] sm:mx-8">
      <summary className="cursor-pointer px-4 py-3 text-[13.5px] font-semibold text-[#B91C1C]">
        {open.length === 1 ? "1 email did not arrive" : `${open.length} emails did not arrive`}
      </summary>
      <ul className="max-h-72 overflow-y-auto">
        {open.map((f) => (
          <li
            key={f.id}
            className="flex items-center gap-3 border-t border-[var(--border)] px-4 py-3"
          >
            <span className="min-w-0 flex-1 text-[12.5px] text-[var(--txt2)]">
              <span className="block break-words text-[13.5px] font-semibold text-[var(--txt)]">
                {f.to_email}
              </span>
              <span className="block break-words">
                {f.subject}, {formatDate(f.created_at)}
              </span>
              <span className="line-clamp-2 block break-words">{f.error}</span>
            </span>
            <button type="button" onClick={() => markDone(f.id)} className={BTN}>
              Done
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

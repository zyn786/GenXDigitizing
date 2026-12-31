"use client";

import { useState } from "react";
import Link from "next/link";
import { Panel } from "@/components/portals/Dash";
import { BTN } from "@/components/portals/ListTools";
import { formatCurrency } from "@/lib/utils";
import type { WinBackCustomer } from "@/lib/win-back";

const FIRST = 3;

/** Past customers to email. The button opens a drafted message to review first. */
export function WinBackPanel({ customers }: { customers: WinBackCustomer[] }) {
  const [showAll, setShowAll] = useState(false);
  if (customers.length === 0) return null;
  const visible = showAll ? customers : customers.slice(0, FIRST);

  return (
    <Panel title="Win back customers">
      <p className="px-4 pb-3 text-[13px] text-[var(--txt2)] sm:px-5">
        They ordered before but not lately. You can edit the email before it is sent.
      </p>
      <ul>
        {visible.map((c) => (
          <li
            key={c.clientId}
            className="flex items-center gap-3 border-t border-[var(--border)] px-4 py-3 sm:px-5"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-[var(--txt)]">
                {c.name}
              </span>
              <span className="block text-[12.5px] text-[var(--txt2)]">
                {formatCurrency(c.spent)} spent, last order {c.daysSince} days ago
              </span>
            </span>
            <Link
              href={`/admin/email?client=${c.clientId}`}
              aria-label={`Email ${c.name}`}
              className={BTN}
            >
              Email
            </Link>
          </li>
        ))}
      </ul>
      {customers.length > FIRST && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="block w-full border-t border-[var(--border)] px-4 py-3 text-left text-[13px] font-semibold text-[#2563EB] transition-colors hover:bg-[var(--elevated)] sm:px-5"
        >
          {showAll ? "Show fewer" : `Show all ${customers.length}`}
        </button>
      )}
    </Panel>
  );
}

// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatRelative } from "@/lib/utils";
import { BTN, EmptyNote, FilterTabs, Tag } from "@/components/portals/ListTools";

interface Props {
  reviews: any[];
  avgRating: number;
  total: number;
  fiveStarPct: number;
  fourPlusPct: number;
  /** Only admins publish or hide a review; sales staff can read them. */
  canModerate: boolean;
}

export function AdminReviewsUI({ reviews, avgRating, total, fiveStarPct, canModerate }: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [, startTx] = useTransition();
  const [filter, setFilter] = useState(0);

  const filtered = filter === 0 ? reviews : reviews.filter((r) => r.stars === filter);

  async function togglePublished(id: string, current: boolean) {
    const { error } = await supabase
      .from("reviews")
      .update({ is_published: !current } as any)
      .eq("id", id);
    if (error) {
      toast.error("Failed");
      return;
    }
    toast.success(!current ? "Review published" : "Review unpublished");
    startTx(() => router.refresh());
  }

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mb-4 space-y-3">
        {total > 0 && (
          <p className="text-sm text-[var(--txt2)]">
            <strong className="num text-[var(--txt)]">{avgRating}</strong> average from{" "}
            <strong className="num text-[var(--txt)]">{total}</strong> review
            {total === 1 ? "" : "s"}, {fiveStarPct}% gave 5 stars
          </p>
        )}
        <FilterTabs
          label="Filter reviews by stars"
          value={String(filter)}
          onChange={(k) => setFilter(Number(k))}
          tabs={[0, 5, 4, 3, 2, 1].map((n) => ({
            key: String(n),
            label: n === 0 ? "All" : `${n} star${n === 1 ? "" : "s"}`,
            count: n === 0 ? reviews.length : reviews.filter((r) => r.stars === n).length,
          }))}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyNote
          title={reviews.length === 0 ? "No reviews yet" : "No reviews match"}
          body={
            reviews.length === 0
              ? "Customers can leave one after their order is delivered."
              : "Try another star rating."
          }
        />
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {filtered.map((r) => {
            const order = r.orders as any;
            return (
              <li key={r.id} className="flex items-start gap-4 px-4 py-4 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span
                      role="img"
                      aria-label={`${r.stars} of 5 stars`}
                      className="text-[15px] tracking-wide text-[#D97706]"
                    >
                      {"★".repeat(r.stars)}
                      <span className="text-[var(--border3)]">{"★".repeat(5 - r.stars)}</span>
                    </span>
                    {!r.is_published && <Tag>Hidden</Tag>}
                  </p>
                  {r.text && (
                    <p className="mt-1.5 break-words text-[15px] leading-relaxed text-[var(--txt)]">
                      {r.text}
                    </p>
                  )}
                  <p className="mt-1.5 text-[13px] text-[var(--txt2)]">
                    {[
                      (r.clients as any)?.company_name,
                      order?.order_number,
                      order?.service_tiers?.label,
                      formatRelative(r.created_at),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {canModerate && (
                  <button
                    type="button"
                    onClick={() => togglePublished(r.id, r.is_published)}
                    className={BTN}
                  >
                    {r.is_published ? "Hide" : "Publish"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

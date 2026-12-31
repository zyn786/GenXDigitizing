// @ts-nocheck
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { clientName, formatDate } from "@/lib/utils";
import { BTN, BTN_QUIET, EmptyNote, FilterTabs, Tag } from "@/components/portals/ListTools";

function Stars({ count }: { count: number }) {
  return (
    <span
      role="img"
      aria-label={`${count} of 5 stars`}
      className="text-[16px] tracking-wide text-[#D97706]"
    >
      {"★".repeat(count)}
      <span className="text-[var(--border3)]">{"★".repeat(5 - count)}</span>
    </span>
  );
}

export function AdminReviewsUI({
  reviews,
  canModerate,
}: {
  reviews: any[];
  /** Only admins publish or hide a review; sales staff can read them. */
  canModerate: boolean;
}) {
  const router = useRouter();
  const [, startTx] = useTransition();
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState<string | null>(null);

  const shown = reviews.filter(
    (r) => filter === "all" || (filter === "hidden" ? !r.is_published : r.stars === Number(filter))
  );
  const average = reviews.reduce((sum, r) => sum + r.stars, 0) / (reviews.length || 1);

  async function setPublished(r) {
    setSaving(r.id);
    const { data, error } = await createClient()
      .from("reviews")
      .update({ is_published: !r.is_published })
      .eq("id", r.id)
      .select("id");
    setSaving(null);
    // A refused update returns no error and no rows.
    if (error || !data?.length) {
      toast.error("Could not change the review.");
      return;
    }
    toast.success(r.is_published ? "Review hidden" : "Review published");
    startTx(() => router.refresh());
  }

  if (reviews.length === 0) {
    return (
      <div className="portal-content" style={{ background: "var(--bg)" }}>
        <EmptyNote
          title="No reviews yet"
          body="Customers can leave one after their order is delivered."
        />
      </div>
    );
  }

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <p className="num text-[34px] font-bold leading-none text-[var(--txt)]">
            {average.toFixed(1)}
          </p>
          <div>
            <Stars count={Math.round(average)} />
            <p className="text-[13px] text-[var(--txt2)]">
              {reviews.length === 1 ? "From 1 review" : `Average of ${reviews.length} reviews`}
            </p>
          </div>
        </div>
        {/* Filters help only when there is something to choose between. */}
        {reviews.length > 1 && (
          <div className="min-w-0">
            <FilterTabs
              label="Filter reviews"
              value={filter}
              onChange={setFilter}
              tabs={[
                { key: "all", label: "All", count: reviews.length },
                ...[5, 4, 3, 2, 1].map((n) => ({
                  key: String(n),
                  label: `${n} ★`,
                  count: reviews.filter((r) => r.stars === n).length,
                })),
                {
                  key: "hidden",
                  label: "Hidden",
                  count: reviews.filter((r) => !r.is_published).length,
                },
              ]}
            />
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <EmptyNote title="No reviews match" body="Try another filter." />
      ) : (
        <ul
          className={
            shown.length > 1 ? "grid grid-cols-1 items-start gap-4 lg:grid-cols-2" : "max-w-2xl"
          }
        >
          {shown.map((r) => (
            <li
              key={r.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
              style={{ opacity: saving === r.id ? 0.6 : 1 }}
            >
              <div className="flex items-center justify-between gap-3">
                <Stars count={r.stars} />
                {!r.is_published && <Tag>Hidden</Tag>}
              </div>
              <p className="mt-2 break-words text-[15px] leading-relaxed text-[var(--txt)]">
                {r.text || <span className="text-[var(--txt2)]">Stars only, no text</span>}
              </p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="min-w-0 text-[13px] text-[var(--txt2)]">
                  <span className="block truncate font-semibold text-[var(--txt)]">
                    {clientName(r.clients)}
                  </span>
                  {r.orders?.order_number && (
                    <>
                      <Link
                        href={`/admin/orders/${r.orders.id}`}
                        className="text-[var(--txt2)] underline decoration-[var(--border3)] underline-offset-2 hover:text-[#2563EB]"
                      >
                        {r.orders.order_number}
                      </Link>
                      {", "}
                    </>
                  )}
                  {formatDate(r.created_at)}
                </p>
                {canModerate && (
                  <button
                    type="button"
                    disabled={saving === r.id}
                    onClick={() => setPublished(r)}
                    aria-label={`${r.is_published ? "Hide" : "Publish"} the review from ${clientName(r.clients)}`}
                    className={r.is_published ? BTN_QUIET : BTN}
                  >
                    {r.is_published ? "Hide" : "Publish"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

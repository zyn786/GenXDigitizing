export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import { Star } from "lucide-react";
import { getAdminUser } from "@/lib/supabase/get-user";
import { createClient } from "@/lib/supabase/server";
import { Topbar } from "@/components/portals/Topbar";
import { BTN_PRIMARY, EmptyNote, Tag } from "@/components/portals/ListTools";
import { cn, formatDate } from "@/lib/utils";

export default async function MyReviewsPage() {
  const user = await getAdminUser();
  if (!user.client_id) redirect("/client");

  const { data, error } = await createClient()
    .from("reviews")
    .select(
      "id, stars, text, is_published, created_at, orders(id, order_number, design_name, service_tiers(label))"
    )
    .eq("client_id", user.client_id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`[my-reviews] ${error.message}`);
  const reviews = (data ?? []) as any[];

  return (
    <>
      <Topbar title="My Reviews" subtitle="What you said about our work" user={user as any} />
      <div className="portal-content" style={{ background: "var(--bg)" }}>
        <div className="mx-auto w-full max-w-[860px]">
          {reviews.length === 0 ? (
            <EmptyNote
              title="No reviews yet"
              body="You can rate an order once its files are delivered."
            >
              <Link href="/client/my-orders" className={BTN_PRIMARY}>
                See my orders
              </Link>
            </EmptyNote>
          ) : (
            <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              {reviews.map((r) => (
                <li key={r.id} className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <Stars n={r.stars} />
                    <Tag tone={r.is_published ? "green" : "gray"}>
                      {r.is_published ? "On our website" : "Private"}
                    </Tag>
                  </div>
                  {r.text && (
                    <p className="mt-2.5 whitespace-pre-line break-words text-[15px] leading-relaxed text-[var(--txt)]">
                      {r.text}
                    </p>
                  )}
                  <p className="mt-2 text-[13px] text-[var(--txt2)]">
                    {r.orders && (
                      <>
                        <Link
                          href={`/client/my-orders/${r.orders.id}`}
                          className="font-semibold text-[#2563EB]"
                        >
                          {r.orders.design_name || r.orders.service_tiers?.label || "Order"}
                        </Link>
                        {" · "}
                        <span className="whitespace-nowrap">{r.orders.order_number}</span>
                        {" · "}
                      </>
                    )}
                    {formatDate(r.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span role="img" aria-label={`${n} out of 5 stars`} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={18}
          aria-hidden="true"
          className={cn(i <= n ? "fill-[#F59E0B] text-[#F59E0B]" : "text-[var(--border3)]")}
        />
      ))}
    </span>
  );
}

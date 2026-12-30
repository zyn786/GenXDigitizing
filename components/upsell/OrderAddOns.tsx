import { formatCurrency } from "@/lib/utils";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { addOnsFor, reorderHref, type TierLike } from "@/lib/upsell";

/** "Use this artwork again": other services at live prices, one tap from ordering. */
export function OrderAddOns({
  order,
  tiers,
}: {
  order: {
    order_number: string;
    design_name?: string | null;
    service_tiers?: { category?: string | null } | null;
  };
  tiers: TierLike[];
}) {
  const category = order.service_tiers?.category ?? null;
  const addOns = addOnsFor(category, tiers);
  const rows = [
    ...(category && tiers.some((t) => t.category === category)
      ? [
          {
            category,
            title: "Another size or placement",
            reason: "Same artwork, resized for a different spot.",
            from: null,
          },
        ]
      : []),
    ...addOns,
  ];
  if (!rows.length) return null;

  return (
    <section
      aria-labelledby="add-ons-heading"
      className="mb-3 rounded-xl border border-dashed border-[var(--border3)] bg-[var(--surface)] p-4 sm:p-5"
    >
      <h3 id="add-ons-heading" className="font-syne text-[15px] font-bold text-[var(--txt)]">
        Use this artwork again
      </h3>
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {rows.map((r) => (
          <li key={r.title}>
            <Link
              href={reorderHref({
                category: r.category,
                designName: order.design_name,
                orderNumber: order.order_number,
              })}
              className="group flex min-h-[56px] items-center gap-3 py-2.5 no-underline"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-[var(--txt)]">
                  {r.title}
                </span>
                <span className="block text-[12.5px] text-[var(--txt2)]">{r.reason}</span>
              </span>
              {r.from !== null && (
                <span className="num flex-shrink-0 text-[13px] font-semibold text-[var(--txt)]">
                  from {formatCurrency(Number(r.from))}
                </span>
              )}
              <ArrowRight
                size={15}
                aria-hidden="true"
                className="flex-shrink-0 text-[var(--txt3)] group-hover:text-[var(--blue)]"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

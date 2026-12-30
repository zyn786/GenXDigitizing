import { SITE_CLAIMS } from "@/lib/site-config";
import { TURNAROUND_HOURS } from "@/lib/sla";

export interface LiveStats {
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  reviewCount: number;
  avgRating?: number | null;
}

/**
 * Live counts are only shown once they are worth showing.
 *
 * Below this, the row falls back to published policy claims — which are true
 * statements about price, turnaround and revisions, never invented numbers.
 * Hiding a weak real number is not a false claim; inventing a strong one is.
 * Raise or lower this to taste — it is the only knob.
 */
export const MIN_LIVE_COUNT = 10;

/** All-time order totals shown on the homepage. Owner-set; update here. */
export const ORDER_TOTALS = {
  delivered: "1000+",
  placed: "400+",
} as const;

export function TrustStatsSection({ stats }: { stats?: LiveStats }) {
  // Delivered and placed totals are the business's own all-time figures
  // (ORDER_TOTALS, set by the owner, including orders handled before this
  // platform). Rating and in-production counts are read live from the database
  // (getLiveStats in app/(marketing)/home/page.tsx) and only shown once they
  // reach MIN_LIVE_COUNT.
  const live: { value: number | string; suffix?: string; label: string }[] = [
    { value: ORDER_TOTALS.delivered, label: "Designs delivered" },
    { value: ORDER_TOTALS.placed, label: "Orders placed" },
  ];

  if (stats?.avgRating && stats.reviewCount >= MIN_LIVE_COUNT) {
    live.push({
      value: stats.avgRating,
      suffix: "/5",
      label: `From ${stats.reviewCount.toLocaleString()} verified reviews`,
    });
  }
  if (stats?.activeOrders && stats.activeOrders >= MIN_LIVE_COUNT) {
    live.push({ value: stats.activeOrders, label: "Orders in production" });
  }

  /**
   * Turnaround comes from `TURNAROUND_HOURS`, never a literal. This row
   * previously hardcoded "12h", which contradicted the 24 hours the system
   * actually schedules (lib/sla.ts), the "3–24h" the rest of the site states,
   * and the terms — and it was the copy shown on the homepage, because the
   * live row is suppressed below MIN_LIVE_COUNT. It also slipped past
   * lib/turnaround-claim.test.ts, whose regexes look for the two characters
   * "12h" adjacent in source; as separate JSX props they never are.
   */
  const policy = [
    { value: SITE_CLAIMS.price.value, label: "Standard designs" },
    {
      value: String(TURNAROUND_HOURS.standard),
      suffix: "h",
      label: "Standard turnaround",
    },
    { value: SITE_CLAIMS.revisions.value, label: "Unlimited revisions" },
    { value: SITE_CLAIMS.formats.value, label: "Machine formats" },
  ];

  const row = [...live, ...policy].slice(0, 4);

  return (
    <section aria-label="Key figures" className="border-b border-[var(--border)] bg-[var(--surface)]">
      <dl className="mx-auto grid max-w-[1200px] grid-cols-2 gap-y-7 px-5 py-8 sm:px-8 md:grid-cols-4 md:py-10">
        {row.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse md:border-l md:border-dashed md:border-[var(--border3)] md:pl-6">
            <dt className="mt-1 text-[13px] text-[var(--txt2)]">{stat.label}</dt>
            <dd className="num font-syne text-3xl font-bold leading-none text-[var(--txt)] md:text-[38px]">
              {typeof stat.value === "number" ? stat.value.toLocaleString("en-US") : stat.value}
              {stat.suffix ?? ""}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

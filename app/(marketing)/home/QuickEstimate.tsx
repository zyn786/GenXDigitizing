"use client";

import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { LinkButton } from "@/components/ui/LinkButton";
import { addOnsFor, bestPlan } from "@/lib/upsell";

export interface Tier {
  id: string;
  category: string;
  label: string;
  size_desc: string;
  price: number;
  is_big_design: boolean;
}

const NAMES: Record<string, string> = {
  digitizing: "Embroidery",
  vector: "Vector",
  sewout: "Patch",
};
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Price before any form: the live tier prices, times quantity. */
export function QuickEstimate({ tiers, standardPrice }: { tiers: Tier[]; standardPrice: number }) {
  const categories = useMemo(
    () => Object.keys(NAMES).filter((c) => tiers.some((t) => t.category === c)),
    [tiers]
  );
  const [category, setCategory] = useState(categories[0]);
  const inCategory = tiers.filter((t) => t.category === category);
  const [tierId, setTierId] = useState<string | undefined>(inCategory[0]?.id);
  const tier = inCategory.find((t) => t.id === tierId) ?? inCategory[0];
  const [qty, setQty] = useState(1);
  if (!tier) return null;

  const total = Number(tier.price) * qty;
  // Plan credits are one per standard design, so the comparison only holds there.
  const plan = Number(tier.price) === standardPrice && !tier.is_big_design ? bestPlan(qty, standardPrice) : null;
  const addOn = addOnsFor(category, tiers)[0];

  return (
    <div className="w-full rounded-2xl bg-white p-5 text-[var(--txt)] shadow-[0_24px_60px_rgba(5,8,22,0.35)] sm:p-6">
      <h2 className="mb-4 font-syne text-xl font-bold">See your price</h2>

      <div role="group" aria-label="Service" className="mb-4 flex gap-1 rounded-lg bg-[var(--elevated)] p-1">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === category}
            onClick={() => {
              setCategory(c);
              setTierId(tiers.find((t) => t.category === c)?.id);
            }}
            className={`min-h-[44px] flex-1 rounded-md text-[13px] font-semibold ${
              c === category ? "bg-white text-[var(--txt)] shadow-sm" : "text-[var(--txt2)]"
            }`}
          >
            {NAMES[c]}
          </button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-[1fr_auto] gap-3">
        <div>
          <label htmlFor="estimate-tier" className="mb-1.5 block text-[12px] font-medium text-[var(--txt2)]">
            Size
          </label>
          <select
            id="estimate-tier"
            value={tier.id}
            onChange={(e) => setTierId(e.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-[var(--border2)] bg-white px-3 text-sm"
          >
            {inCategory.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} ({t.size_desc})
              </option>
            ))}
          </select>
        </div>
        <div role="group" aria-label="Number of designs">
          <span className="mb-1.5 block text-[12px] font-medium text-[var(--txt2)]">Designs</span>
          <div className="flex h-11 items-center rounded-lg border border-[var(--border2)]">
            <button
              type="button"
              aria-label="One fewer design"
              disabled={qty <= 1}
              onClick={() => setQty(qty - 1)}
              className="flex h-full w-10 items-center justify-center disabled:opacity-30"
            >
              <Minus size={15} />
            </button>
            <span className="num w-7 text-center text-sm font-semibold" aria-live="polite">
              {qty}
            </span>
            <button
              type="button"
              aria-label="One more design"
              disabled={qty >= 50}
              onClick={() => setQty(qty + 1)}
              className="flex h-full w-10 items-center justify-center disabled:opacity-30"
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-end justify-between border-t border-dashed border-[var(--border3)] pt-4">
        <p className="text-[13px] leading-snug text-[var(--txt2)]">
          Revisions, rush and
          <br />
          all formats included
        </p>
        <p className="num font-syne text-4xl font-bold leading-none" aria-live="polite">
          {usd(total)}
        </p>
      </div>

      {plan ? (
        <p className="mt-3 rounded-lg bg-[var(--success-light)] px-3 py-2.5 text-[13px] text-[var(--success-text)]">
          <strong>{usd(plan.monthlyCost)}</strong> on the {plan.label} plan, {usd(plan.saving)} less.{" "}
          <a href="/subscribe" className="font-semibold underline">
            Compare plans
          </a>
        </p>
      ) : (
        addOn && (
          <p className="mt-3 text-[13px] text-[var(--txt2)]">
            Add {addOn.title.toLowerCase()} of the same art from <strong>{usd(addOn.from)}</strong>.
          </p>
        )
      )}

      <LinkButton href="/upload" size="lg" className="mt-4 w-full">
        Upload your design
      </LinkButton>
      <p className="mt-2.5 text-center text-[12px] text-[var(--txt3)]">Pay after you approve the preview.</p>
    </div>
  );
}

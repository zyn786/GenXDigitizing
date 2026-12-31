/**
 * Upsell arithmetic. Everything shown to a customer is computed from
 * lib/plans.ts and the live service tiers, so an offer can never quote a price
 * or a saving that checkout does not honour. No invented discounts here.
 */
import { PLAN_CONFIG } from "@/lib/plans";

export interface PlanOption {
  id: string;
  label: string;
  /** What the month costs: the plan plus any extra designs at the per-design price. */
  monthlyCost: number;
  included: number;
  /** Designs beyond the plan's allowance, billed one by one. */
  extra: number;
  saving: number;
}

/**
 * The plan that makes `designs` standard designs a month cheapest, or null when
 * paying per design costs the same or less. `prices` holds the saved plan prices.
 */
export function bestPlan(
  designs: number,
  unitPrice: number,
  prices: Record<string, number> = {}
): PlanOption | null {
  const n = Math.max(0, Math.floor(designs));
  if (!n || !(unitPrice > 0)) return null;
  const payAsYouGo = n * unitPrice;

  let best: PlanOption | null = null;
  for (const [id, plan] of Object.entries(PLAN_CONFIG)) {
    const extra = Math.max(0, n - plan.designs);
    const monthlyCost = (prices[id] ?? plan.price) + extra * unitPrice;
    if (monthlyCost < payAsYouGo && (!best || monthlyCost < best.monthlyCost)) {
      best = {
        id,
        label: plan.label,
        monthlyCost,
        included: plan.designs,
        extra,
        saving: payAsYouGo - monthlyCost,
      };
    }
  }
  return best;
}

/** Choices on the last step of the guest upload form, checked again on the server. */
export const GUEST_ADD_ONS = ["Vector artwork", "Patch design", "Extra size or placement"] as const;
export const GUEST_VOLUMES = ["1-9", "10-29", "30+"] as const;

export interface TierLike {
  id?: string;
  category: string;
  price: number | string;
}

const ADD_ONS: Record<string, { title: string; reason: string }> = {
  digitizing: {
    title: "Embroidery file",
    reason: "Put the same artwork on caps, polos and jackets.",
  },
  vector: {
    title: "Vector artwork",
    reason: "A clean, scalable version for print, signs and web.",
  },
  sewout: {
    title: "Patch design",
    reason: "Turn the same logo into a patch.",
  },
};

export interface AddOn {
  category: string;
  title: string;
  reason: string;
  /** Lowest live price in that category. */
  from: number;
}

/** Other services for the same artwork. Only services on sale right now are offered. */
export function addOnsFor(category: string | null | undefined, tiers: TierLike[]): AddOn[] {
  return Object.entries(ADD_ONS)
    .filter(([cat]) => cat !== category)
    .flatMap(([cat, copy]) => {
      const prices = tiers
        .filter((t) => t.category === cat)
        .map((t) => Number(t.price))
        .filter((p) => p > 0);
      return prices.length ? [{ category: cat, ...copy, from: Math.min(...prices) }] : [];
    });
}

/** Link that opens the order wizard with the same artwork already described. */
export function reorderHref(input: {
  category: string;
  designName?: string | null;
  orderNumber?: string | null;
}): string {
  const p = new URLSearchParams({ category: input.category });
  if (input.designName) p.set("design", input.designName.slice(0, 100));
  if (input.orderNumber) p.set("from", input.orderNumber);
  return `/client/new-order?${p}`;
}

/** Read those params back. Values land in form fields, so only shape is checked. */
export function readReorder(params: { get(k: string): string | null }) {
  const category = params.get("category");
  const from = params.get("from");
  return {
    category: category && category in ADD_ONS ? category : null,
    designName: (params.get("design") ?? "").slice(0, 100),
    from: from && /^[\w-]{1,40}$/.test(from) ? from : null,
  };
}

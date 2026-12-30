"use client";

import { useState } from "react";
import { bestPlan } from "@/lib/upsell";
import { PLAN_CONFIG } from "@/lib/plans";
import { LinkButton } from "@/components/ui/LinkButton";

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/**
 * "How many designs a month?" answered with real plan prices. When paying per
 * design is cheaper it says so; a plan nobody needs is a refund request.
 */
export function PlanPlanner({
  unitPrice,
  initial = 20,
  href = "/subscribe",
}: {
  unitPrice: number;
  initial?: number;
  href?: string;
}) {
  const [designs, setDesigns] = useState(initial);
  const plan = bestPlan(designs, unitPrice);
  const perDesign = designs * unitPrice;

  return (
    <div className="grid overflow-hidden rounded-2xl bg-[var(--ink)] text-white md:grid-cols-[1.1fr_1fr]">
      <div className="p-6 sm:p-9">
        <h3 className="mb-2 font-syne text-2xl font-bold leading-tight sm:text-[28px]">
          Order every month? Check if a plan is cheaper.
        </h3>
        <p className="mb-7 max-w-[44ch] text-sm leading-relaxed text-white/70">
          Slide to your usual monthly volume. Prices are for standard designs. Large designs use
          more plan credits.
        </p>
        <label
          htmlFor="planner-designs"
          className="mb-1 flex items-baseline justify-between text-sm"
        >
          <span className="text-white/80">Designs a month</span>
          <output htmlFor="planner-designs" className="num font-syne text-3xl font-bold">
            {designs}
          </output>
        </label>
        <input
          id="planner-designs"
          type="range"
          min={1}
          max={100}
          value={designs}
          onChange={(e) => setDesigns(Number(e.target.value))}
          className="h-11 w-full cursor-pointer accent-[var(--orange)]"
        />
      </div>

      <div className="flex flex-col justify-center border-t border-dashed border-white/25 bg-white/[0.05] p-6 sm:p-9 md:border-l md:border-t-0">
        <dl className="num space-y-3 text-sm" aria-live="polite">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-white/70">Paying per design</dt>
            <dd className={plan ? "text-white/60 line-through" : "font-syne text-2xl font-bold"}>
              {usd(perDesign)}
            </dd>
          </div>
          {plan ? (
            <>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-white/70">
                  {plan.label} plan
                  {plan.extra > 0 && (
                    <span className="block text-[12px] text-white/55">
                      {usd(PLAN_CONFIG[plan.id].price)} + {plan.extra} extra at {usd(unitPrice)}
                    </span>
                  )}
                </dt>
                <dd className="font-syne text-2xl font-bold">{usd(plan.monthlyCost)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-white/15 pt-3">
                <dt className="font-semibold text-[#86EFAC]">You save each month</dt>
                <dd className="font-syne text-2xl font-bold text-[#86EFAC]">{usd(plan.saving)}</dd>
              </div>
            </>
          ) : (
            <p className="border-t border-white/15 pt-3 text-white/70">
              At this volume, paying per design is the better deal. No plan needed.
            </p>
          )}
        </dl>
        <LinkButton href={plan ? href : "/upload"} variant="light" className="mt-6 w-full">
          {plan ? "Compare plans" : "Upload a design"}
        </LinkButton>
      </div>
    </div>
  );
}

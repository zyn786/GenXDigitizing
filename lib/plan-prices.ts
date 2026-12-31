import { PLAN_PRICE_KEYS, planPricesFrom } from "@/lib/plans";

/**
 * Plan prices as set on the admin Plans page. Everything that shows or bills a
 * plan reads them here, so a customer is charged the price they were shown.
 * Throws when they cannot be read: billing must not guess.
 */
export async function loadPlanPrices(db: any): Promise<Record<string, number>> {
  const { data, error } = await db
    .from("platform_settings")
    .select("key, value")
    .in("key", PLAN_PRICE_KEYS);
  if (error) throw new Error(`plan prices: ${error.message}`);
  return planPricesFrom(data);
}

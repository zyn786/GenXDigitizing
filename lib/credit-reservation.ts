/**
 * Spend a customer's credits for an order BEFORE the order row is created, so
 * two orders placed at once cannot both spend the same last credit.
 *
 *   plan credits  -> consume_sub_credits (migration 067): one UPDATE that only
 *                    succeeds while enough credits remain.
 *   extra credits -> decrement_credit_balance: already a single guarded UPDATE.
 *
 * Results:
 *   "reserved" - both spent; release them if the order is then not created
 *   "short"    - not enough left (someone else got there first)
 *   "legacy"   - 067 is not applied; the caller keeps its old post-insert path
 *   "failed"   - database error; nothing is left spent
 */
export type Reservation = "reserved" | "short" | "legacy" | "failed";

type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>;
type Db = { rpc: Rpc; from: (t: string) => any };

export interface CreditSpend {
  subscriptionId: string | null;
  clientId: string;
  planCredits: number;
  extraCredits: number;
}

/** PostgREST / Postgres "function does not exist". */
export function isMissingFunction(error: any): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    /could not find the function|function .* does not exist/i.test(error.message ?? "")
  );
}

export async function reserveCredits(db: Db, spend: CreditSpend): Promise<Reservation> {
  const { subscriptionId, clientId, planCredits, extraCredits } = spend;
  let planTaken = false;

  if (planCredits > 0) {
    if (!subscriptionId) return "failed";
    const { data, error } = await db.rpc("consume_sub_credits", {
      p_sub_id: subscriptionId,
      p_amount: planCredits,
    });
    if (error) {
      if (isMissingFunction(error)) return "legacy";
      console.error("[credits] consume_sub_credits failed:", error.message ?? error);
      return "failed";
    }
    if (data !== true) return "short";
    planTaken = true;
  }

  if (extraCredits > 0) {
    const { data, error } = await db.rpc("decrement_credit_balance", {
      p_client_id: clientId,
      p_amount: extraCredits,
    });
    if (error || data !== true) {
      if (planTaken) await releaseCredits(db, { ...spend, extraCredits: 0 });
      if (error) {
        console.error("[credits] decrement_credit_balance failed:", error.message ?? error);
        return "failed";
      }
      return "short";
    }
  }

  return "reserved";
}

/**
 * Give back credits reserved for an order that was not created. Best effort,
 * and logged loudly when it fails, because the customer is out of pocket.
 */
export async function releaseCredits(db: Db, spend: CreditSpend): Promise<boolean> {
  const { subscriptionId, clientId, planCredits, extraCredits } = spend;
  let ok = true;

  // decrement_sub_usage(uuid) is the atomic one-at-a-time version from 016.
  if (planCredits > 0 && subscriptionId) {
    for (let i = 0; i < planCredits; i++) {
      const { error } = await db.rpc("decrement_sub_usage", { sub_id: subscriptionId });
      if (error) {
        ok = false;
        console.error(
          `[credits] RELEASE FAILED: ${planCredits - i} plan credit(s) on subscription ${subscriptionId}:`,
          error.message ?? error
        );
        break;
      }
    }
  }

  // No increment RPC exists for the extra balance: compare-and-set, retried.
  if (extraCredits > 0) {
    let done = false;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      const { data: row } = await db
        .from("clients")
        .select("credit_balance")
        .eq("id", clientId)
        .single();
      if (!row) break;
      const current = Number(row.credit_balance) || 0;
      const { data: updated } = await db
        .from("clients")
        .update({ credit_balance: current + extraCredits })
        .eq("id", clientId)
        .eq("credit_balance", row.credit_balance)
        .select("id");
      done = Array.isArray(updated) && updated.length > 0;
    }
    if (!done) {
      ok = false;
      console.error(
        `[credits] RELEASE FAILED: ${extraCredits} extra credit(s) for client ${clientId}`
      );
    }
  }

  return ok;
}

// @ts-nocheck
import { createAdminClient } from "@/lib/supabase/server";
import { orderThread, type OrderMessage } from "@/lib/order-messages";

/**
 * The customer conversation on one order. Reads with the service role, so the
 * page must already have checked that this person may open the order.
 * Null when it could not be read, so the page can say so.
 */
export async function loadOrderMessages(
  orderId: string,
  customerId: string | null | undefined
): Promise<OrderMessage[] | null> {
  if (!customerId) return [];
  const { data, error } = await createAdminClient()
    .from("messages")
    .select("id, body, created_at, from_user, to_user, is_read, sender:from_user ( full_name )")
    .eq("order_id", orderId)
    .or(`from_user.eq.${customerId},to_user.eq.${customerId}`)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) {
    console.error("[loadOrderMessages]", error.message);
    return null;
  }
  return orderThread(data ?? [], customerId);
}

/** Ids of the customer's orders with a message from us they have not opened. */
export async function ordersWithNewMessages(customerId: string): Promise<string[]> {
  const { data, error } = await createAdminClient()
    .from("messages")
    .select("order_id")
    .eq("to_user", customerId)
    .eq("is_read", false)
    .not("order_id", "is", null)
    .limit(500);
  if (error) console.error("[ordersWithNewMessages]", error.message);
  return [...new Set((data ?? []).map((m) => m.order_id))];
}

/** Marks `orders.admin_notes` as the customer's own change request. */
export const CUSTOMER_CHANGE = "The customer asked for: ";

const REQUEST = /^Revision Requested\n[\s\S]*?\n\nDetails: ([\s\S]*)$/;

/**
 * The customer's change requests on an order. Each is stored once per admin in
 * `messages`, next to old chat messages, which are left out.
 */
export function changeRequests(rows: { id: string; body: string | null; created_at: string }[]) {
  const seen = new Set<string>();
  return rows.flatMap(({ id, body, created_at }) => {
    const text = REQUEST.exec(body ?? "")?.[1]?.trim();
    const key = `${created_at}|${text}`;
    if (!text || seen.has(key)) return [];
    seen.add(key);
    return [{ id, text, created_at }];
  });
}

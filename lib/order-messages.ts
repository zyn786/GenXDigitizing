/** Marks `orders.admin_notes` as the customer's own change request. */
export const CUSTOMER_CHANGE = "The customer asked for: ";

export const MAX_ORDER_MESSAGE = 2000;

export interface MessageRow {
  id: string;
  body: string | null;
  created_at: string;
  from_user: string;
  to_user: string;
  is_read: boolean;
  sender?: { full_name: string | null } | null;
}

export interface OrderMessage {
  id: string;
  text: string;
  at: string;
  /** Written by the customer, not by us. */
  fromCustomer: boolean;
  /** A request for changes, sent with the "ask for changes" form. */
  isRequest: boolean;
  name: string;
  isRead: boolean;
}

const REQUEST = /^Revision Requested\n[\s\S]*?\n\nDetails: ([\s\S]*)$/;

/**
 * The conversation between the customer and us on one order, oldest first.
 *
 * Only rows the customer is part of: notes between us and the designer are
 * stored on the same order and must never be shown to the customer. A change
 * request is stored once per admin and is shown once.
 */
export function orderThread(rows: MessageRow[], customerId: string): OrderMessage[] {
  const seen = new Map<string, OrderMessage>();
  for (const row of rows) {
    const fromCustomer = row.from_user === customerId;
    if (!fromCustomer && row.to_user !== customerId) continue;
    const request = REQUEST.exec(row.body ?? "")?.[1];
    const text = (request ?? row.body ?? "").trim();
    if (!text) continue;
    const key = request ? `${row.created_at}|${text}` : row.id;
    const known = seen.get(key);
    if (known) {
      known.isRead = known.isRead && row.is_read;
      continue;
    }
    seen.set(key, {
      id: row.id,
      text,
      at: row.created_at,
      fromCustomer,
      isRequest: request !== undefined,
      name: row.sender?.full_name || (fromCustomer ? "Customer" : "GenX Digitizing"),
      isRead: row.is_read,
    });
  }
  return [...seen.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Orders with a customer message nobody on our side has read, oldest first. */
export function ordersWaitingForReply(
  rows: (MessageRow & {
    orders: { id: string; order_number: string; clients: { user_id: string | null } | null } | null;
  })[]
) {
  const waiting = new Map<string, { order: any; at: string; text: string }>();
  for (const row of rows) {
    const customerId = row.orders?.clients?.user_id;
    if (!row.orders || !customerId || row.from_user !== customerId || row.is_read) continue;
    const [message] = orderThread([row], customerId);
    if (!message) continue;
    const first = waiting.get(row.orders.id);
    waiting.set(row.orders.id, {
      order: row.orders,
      at: first?.at ?? message.at,
      text: message.text,
    });
  }
  return [...waiting.values()];
}

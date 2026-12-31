import { describe, expect, it } from "vitest";
import { orderThread, ordersWaitingForReply, type MessageRow } from "./order-messages";

const at = (h: number) => new Date(Date.UTC(2027, 0, 1, h)).toISOString();
const row = (over: Partial<MessageRow>): MessageRow => ({
  id: "m",
  body: "Hello",
  created_at: at(1),
  from_user: "customer",
  to_user: "admin1",
  is_read: false,
  ...over,
});
const REQUEST =
  "Revision Requested\n\nOrder: GX-1\nClient: Ann\n\nDetails: Thicker text\n\nand darker";

describe("orderThread", () => {
  it("never shows the customer what we wrote to the designer", () => {
    const thread = orderThread(
      [
        row({ id: "1" }),
        row({ id: "2", from_user: "admin1", to_user: "designer", body: "Be quick" }),
        row({ id: "3", from_user: "designer", to_user: "admin1", body: "Done" }),
        row({ id: "4", from_user: "admin1", to_user: "customer", body: "Hi", created_at: at(2) }),
      ],
      "customer"
    );
    expect(thread.map((m) => [m.id, m.fromCustomer])).toEqual([
      ["1", true],
      ["4", false],
    ]);
  });

  it("shows a change request once, unread until every copy is read", () => {
    const [request, ...rest] = orderThread(
      [
        row({ id: "1", body: REQUEST, is_read: true }),
        row({ id: "2", body: REQUEST, to_user: "admin2" }),
      ],
      "customer"
    );
    expect(rest).toEqual([]);
    expect(request).toMatchObject({
      text: "Thicker text\n\nand darker",
      isRequest: true,
      isRead: false,
    });
  });

  it("keeps two equal messages and sorts by time", () => {
    const thread = orderThread(
      [row({ id: "2", created_at: at(5) }), row({ id: "1" }), row({ id: "3", body: "  " })],
      "customer"
    );
    expect(thread.map((m) => m.id)).toEqual(["1", "2"]);
  });
});

describe("ordersWaitingForReply", () => {
  it("lists each order once, for unread customer messages only", () => {
    const orders = { id: "o1", order_number: "GX-1", clients: { user_id: "customer" } };
    const waiting = ordersWaitingForReply([
      { ...row({ id: "1" }), orders },
      { ...row({ id: "2", body: "Any news?", created_at: at(3) }), orders },
      { ...row({ id: "3", is_read: true }), orders: { ...orders, id: "o2" } },
      { ...row({ id: "4", from_user: "admin1", to_user: "customer" }), orders },
      { ...row({ id: "5" }), orders: null },
    ]);
    expect(waiting).toEqual([{ order: orders, at: at(1), text: "Any news?" }]);
  });
});

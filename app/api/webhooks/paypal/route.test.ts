import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  status: vi.fn(),
  refund: vi.fn(),
  owner: vi.fn(),
  orderUpdate: vi.fn(),
}));

vi.mock("@/lib/payments/paypal", () => ({
  verifyPayPalWebhook: async () => true,
  readCapture: vi.fn(),
  getCaptureStatus: mocks.status,
}));
vi.mock("@/lib/payments/settle", () => ({
  completePayPalOrder: vi.fn(),
  settlePayPalCapture: vi.fn(),
  refundInvoice: mocks.refund,
}));
vi.mock("@/lib/whatsapp/alerts", () => ({ alertOwner: mocks.owner }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    from: (table: string) =>
      table === "orders"
        ? { update: (u: unknown) => ({ eq: async () => (mocks.orderUpdate(u), { error: null }) }) }
        : {
            select: () => ({
              in: () => ({
                limit: async () => ({
                  data: [{ id: "i1", invoice_number: "INV-1", amount: "25.00", order_id: "o1" }],
                  error: null,
                }),
              }),
            }),
          },
  }),
}));

import { POST } from "./route";

const refund = (value: string) =>
  POST(
    new Request("http://test", {
      method: "POST",
      body: JSON.stringify({
        event_type: "PAYMENT.CAPTURE.REFUNDED",
        resource: {
          id: "R1",
          amount: { value, currency_code: "USD" },
          links: [{ rel: "up", href: "https://api-m.paypal.com/v2/payments/captures/CAP1" }],
        },
      }),
    }) as never
  );

describe("PayPal refunds", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.refund.mockResolvedValue({ result: "refunded", changes: ["The plan has ended."] });
  });

  it("keeps the invoice paid while only part is refunded", async () => {
    mocks.status.mockResolvedValue("PARTIALLY_REFUNDED");
    expect((await refund("10.00")).status).toBe(200);
    expect(mocks.status).toHaveBeenCalledWith("CAP1");
    expect(mocks.refund).not.toHaveBeenCalled();
    expect(mocks.orderUpdate).not.toHaveBeenCalled();
  });

  it("refunds the invoice when partial refunds reach the full amount", async () => {
    mocks.status.mockResolvedValue("REFUNDED");
    await refund("15.00");
    expect(mocks.refund).toHaveBeenCalledWith(expect.anything(), "i1");
    expect(mocks.orderUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: "refunded" }));
    expect(mocks.owner.mock.calls[0][0].lines).toContain("The plan has ended.");
  });

  it("does not need PayPal for a refund of the whole amount", async () => {
    await refund("25.00");
    expect(mocks.status).not.toHaveBeenCalled();
    expect(mocks.refund).toHaveBeenCalledTimes(1);
  });

  it("asks PayPal to retry when the refund could not be worked out or saved", async () => {
    mocks.status.mockRejectedValueOnce(new Error("PayPal down"));
    expect((await refund("10.00")).status).toBe(500);
    mocks.refund.mockResolvedValueOnce({ result: "error", changes: [] });
    expect((await refund("25.00")).status).toBe(500);
  });
});

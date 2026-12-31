// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { notifyRole, notifyUser } from "@/lib/notify-server";
import { alertOwner } from "@/lib/whatsapp/alerts";
import { emailOrderMessage } from "@/lib/email";
import { MAX_ORDER_MESSAGE } from "@/lib/order-messages";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Who is asking, and which order. Only the customer who owns the order and
 * admins get past this. Anyone else is told the order does not exist, so the
 * route cannot be used to find out which orders do.
 */
async function open(orderId: string) {
  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (!user) return { response: fail("Please sign in again.", 401) };

  const db = createAdminClient();
  const [{ data: me }, { data: order }] = await Promise.all([
    db.from("users").select("id, full_name, role, is_active").eq("id", user.id).maybeSingle(),
    db
      .from("orders")
      .select("id, order_number, clients ( user_id, users ( full_name, email ) )")
      .eq("id", orderId)
      .maybeSingle(),
  ]);
  const customerId = order?.clients?.user_id ?? null;
  const isAdmin = me?.role === "admin";
  if (!order || !me?.is_active || (!isAdmin && customerId !== user.id)) {
    return { response: fail("Order not found.", 404) };
  }
  return { db, me, order, customerId, isAdmin };
}

/** Send a message on an order: the customer to us, or an admin to the customer. */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const found = await open(id);
    if (found.response) return found.response;
    const { db, me, order, customerId, isAdmin } = found;

    const { text: raw } = await req.json().catch(() => ({}));
    const text = typeof raw === "string" ? raw.replace(/\r\n/g, "\n").trim() : "";
    if (!text) return fail("Write a message first.", 400);
    if (text.length > MAX_ORDER_MESSAGE) {
      return fail(`Keep it under ${MAX_ORDER_MESSAGE} characters.`, 400);
    }
    if (!customerId) {
      return fail("This customer has no account yet. Send an email instead.", 422);
    }
    if (!checkRateLimit("order-message", me.id, 15, 60 * 1000)) {
      return fail("Too many messages at once. Wait a minute.", 429);
    }

    let to = customerId;
    if (!isAdmin) {
      // Every admin sees the message on the order. The row needs one receiver.
      const { data: admins } = await db
        .from("users")
        .select("id")
        .eq("role", "admin")
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .limit(1);
      to = admins?.[0]?.id;
      if (!to) return fail("Could not send. Please email us instead.", 500);
    }

    // Someone who has not opened the last message has been told already.
    const unread = db
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("order_id", order.id)
      .eq("is_read", false);
    const { count: waiting } = await (isAdmin
      ? unread.eq("to_user", customerId)
      : unread.eq("from_user", customerId));

    const { error } = await db
      .from("messages")
      .insert({ from_user: me.id, to_user: to, order_id: order.id, body: text });
    if (error) {
      console.error("[order-messages] insert:", error.message);
      return fail("Could not send. Please try again.", 500);
    }

    const customer = order.clients.users;
    const snippet = text.length > 140 ? `${text.slice(0, 140)}…` : text;
    if (isAdmin) {
      await Promise.all([
        notifyUser(customerId, {
          type: "message",
          title: `New message about ${order.order_number}`,
          body: snippet,
          action_url: `/client/my-orders/${order.id}#messages`,
        }),
        waiting || !customer?.email
          ? null
          : emailOrderMessage({
              to: customer.email,
              clientName: customer.full_name,
              orderNumber: order.order_number,
              orderId: order.id,
              text,
            }),
      ]);
    } else {
      const name = customer?.full_name || "Customer";
      const path = `/admin/orders/${order.id}#messages`;
      await Promise.all([
        notifyRole("admin", {
          type: "message",
          title: `${name} wrote about ${order.order_number}`,
          body: snippet,
          action_url: path,
        }),
        waiting
          ? null
          : alertOwner({
              title: `New message ${order.order_number}`,
              lines: [name, snippet],
              path,
            }),
      ]);
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("[order-messages]", e);
    return fail("Could not send. Please try again.", 500);
  }
}

/** The reader has the messages on screen: mark the other side's as read. */
export async function PATCH(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const found = await open(id);
    if (found.response) return found.response;
    const { db, order, customerId, isAdmin } = found;
    if (!customerId) return NextResponse.json({ success: true });

    const mark = db
      .from("messages")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("order_id", order.id)
      .eq("is_read", false);
    const { error } = await (isAdmin
      ? mark.eq("from_user", customerId)
      : mark.eq("to_user", customerId));
    if (error) throw new Error(error.message);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("[order-messages] read:", e);
    return fail("Could not update.", 500);
  }
}

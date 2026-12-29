// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/**
 * Tells admins and the order's designer that a review was just posted.
 *
 * This used to trust the request body: any signed-in account (anyone can
 * register) could send any order id, order number, name and star count, and
 * every admin plus that order's designer got a notification with that text.
 * `"★".repeat(stars)` with a huge or negative `stars` also threw or built a
 * giant string. Now the caller must own the order, the review must exist and
 * be fresh, and every value shown comes from the database.
 */
const FRESH_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const {
      data: { user },
    } = await createClient().auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let orderId: unknown;
    try {
      ({ orderId } = await req.json());
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    if (typeof orderId !== "string" || !/^[0-9a-f-]{36}$/i.test(orderId)) {
      return NextResponse.json({ error: "Missing or invalid orderId" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: review } = await admin
      .from("reviews")
      .select(
        "stars, created_at, orders ( order_number, clients ( user_id, users ( full_name ) ), designers ( users ( id ) ) )"
      )
      .eq("order_id", orderId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const order = review?.orders as any;
    if (!review || order?.clients?.user_id !== user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    // Only a just-posted review notifies; replays of the call do nothing.
    if (Date.now() - new Date(review.created_at).getTime() > FRESH_MS) {
      return NextResponse.json({ success: true, skipped: "not recent" });
    }

    const stars = Math.min(5, Math.max(1, Math.round(Number(review.stars) || 0)));
    const who = order.clients?.users?.full_name || "Client";
    const num = order.order_number;

    const { data: admins } = await admin
      .from("users")
      .select("id")
      .eq("role", "admin")
      .eq("is_active", true);
    if (admins?.length) {
      await admin.from("notifications").insert(
        admins.map((a: any) => ({
          user_id: a.id,
          type: "review",
          title: `New review — ${num}`,
          body: `${who} left ${"★".repeat(stars)} review`,
          action_url: `/admin/reviews`,
        }))
      );
    }

    const designerUserId = order.designers?.users?.id;
    if (designerUserId) {
      await admin.from("notifications").insert({
        user_id: designerUserId,
        type: "review",
        title: `New review — ${num}`,
        body: `${who} left ${"★".repeat(stars)} — check your completed work!`,
        action_url: `/designer/completed`,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[review-notify]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

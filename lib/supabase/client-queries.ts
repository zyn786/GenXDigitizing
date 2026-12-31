// @ts-nocheck
/**
 * Client & Designer Portal — Server-side data fetching.
 * All functions use the standard server client (RLS enforced).
 */
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { loadPlanPrices } from "@/lib/plan-prices";
import { LIVE_SUB_STATUSES } from "@/lib/plans";
import { getDesignerTurnaroundHours } from "@/lib/supabase/admin-queries";
import {
  extractS3Key,
  isS3Key,
  normalizeStoragePath,
  signLegacyS3,
  signStorageUrl,
} from "@/lib/storage";

// ── Shared helper ────────────────────────────────────────────

/**
 * The order's invoice embed is an object only while invoices.order_id is
 * UNIQUE. Migration 015 drops that constraint (subscription invoices), and
 * PostgREST then returns an array, so `invoices.status` was undefined and
 * paid customers had their delivered files hidden. Accept both shapes; the
 * order counts as paid when its first invoice is, matching the client UI.
 */
export function isOrderPaid(invoices: any): boolean {
  const first = Array.isArray(invoices) ? invoices[0] : invoices;
  return first?.status === "paid";
}

async function signFileUrl(f: any): Promise<any> {
  if (!f?.file_url) return { ...f, signed_url: f?.file_url };

  // Legacy S3 rows — sign via the S3 fallback until data is migrated
  if (isS3Key(f.file_url)) {
    try {
      const key = extractS3Key(f.file_url);
      const signed = await signLegacyS3(key, 86400);
      if (signed) return { ...f, signed_url: signed };
    } catch {
      /* fall through */
    }
    return { ...f, signed_url: f.file_url };
  }

  // New rows store raw storage paths; old rows may store full public/signed URLs
  const storagePath = normalizeStoragePath(f.file_url);
  let signedUrl = f.file_url;

  try {
    const signed = await signStorageUrl(storagePath, f.file_type, 3600);
    if (signed) signedUrl = signed;
  } catch (err: any) {
    console.error("[signFileUrl] Exception:", err?.message ?? err, "file:", f.file_name);
  }

  return { ...f, signed_url: signedUrl };
}

export async function getClientOrders(clientId: string) {
  const supabase = createAdminClient();
  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, design_name, status, client_id, price, turnaround, output_format,
      stitch_count, placement_notes, sla_deadline, created_at, delivered_at,
      service_tiers ( id, label, category, size_desc, est_hours ),
      designers ( users ( full_name ) ),
      clients ( users ( full_name ) ),
      order_files ( id, file_url, file_name, file_type, format ),
      invoices ( id, status, amount, payoneer_checkout_url, pdf_url ),
      reviews ( * )
    `
    )
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[getClientOrders] DB error:", error.message, error.code);
    return [];
  }

  if (!orders?.length) return [];

  // Normalize reviews: PostgREST returns object for one-to-one (UNIQUE FK)
  for (const order of orders) {
    if (order.reviews && !Array.isArray(order.reviews)) {
      order.reviews = [order.reviews];
    }
  }

  // Generate signed URLs for all order_files across all orders
  const signed = await Promise.all(
    orders.map(async (order: any) => {
      const files = (order.order_files ?? []) as any[];
      const signedFiles = await Promise.all(files.map((f: any) => signFileUrl(f)));
      return { ...order, order_files: signedFiles };
    })
  );

  // Payment gating: hide output files if invoice unpaid
  for (const order of signed) {
    if (!isOrderPaid((order as any).invoices)) {
      order.order_files = (order.order_files ?? []).filter((f: any) => f.file_type !== "output");
    }
  }

  return signed;
}

export async function getClientOrderById(orderId: string, clientId: string) {
  const supabase = createAdminClient();
  const { data: order, error } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, design_name, status, price, turnaround, output_format,
      additional_formats, stitch_count, width_inches, height_inches,
      color_count, placement_notes, sla_deadline,
      created_at, assigned_at, in_progress_at, completed_at, delivered_at,
      service_tiers ( id, label, category, size_desc ),
      designers ( users ( full_name ) ),
      order_files ( id, file_url, file_name, file_type, format, stitch_count, file_size_kb, created_at ),
      invoices ( id, status, amount, payoneer_checkout_url ),
      reviews ( * )
    `
    )
    .eq("id", orderId)
    .eq("client_id", clientId)
    .single();

  if (error) {
    console.error("[getClientOrderById] DB error:", error.message, error.code);
    return null;
  }

  if (!order) return null;

  // Normalize reviews: PostgREST returns object for one-to-one (UNIQUE FK)
  if (order.reviews && !Array.isArray(order.reviews)) {
    order.reviews = [order.reviews];
  }

  // Payment gating: hide output files if invoice unpaid
  if (!isOrderPaid((order as any).invoices)) {
    order.order_files = ((order.order_files ?? []) as any[]).filter(
      (f: any) => f.file_type !== "output"
    );
  }

  // Generate signed URLs for all order_files rows (1-hour expiry)
  const files = (order.order_files ?? []) as any[];
  const signedFiles = await Promise.all(files.map((f: any) => signFileUrl(f)));

  return { ...order, order_files: signedFiles };
}

/** Order statuses where work is still under way (a revision is work too). */
export const ACTIVE_ORDER_STATUSES = [
  "submitted",
  "assigned",
  "in_progress",
  "review",
  "approved",
  "revision",
];

/**
 * Everything the client dashboard shows, in one round of parallel queries.
 *
 * Uses the service-role client scoped to `clientId` (which the caller takes
 * from the signed-in session), like getClientOrders: under RLS a client
 * cannot read their own unpublished reviews, so "awaiting review" would
 * count orders they had already reviewed.
 */
export async function getClientDashboard(clientId: string) {
  const db = createAdminClient();
  const [statusRows, recent, unreviewed, unpaid, paid, sub, client] = await Promise.all([
    db.from("orders").select("status").eq("client_id", clientId),
    db
      .from("orders")
      .select(
        "id, order_number, design_name, status, price, turnaround, sla_deadline, created_at, delivered_at, service_tiers ( label, category )"
      )
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(6),
    db
      .from("orders")
      .select("id, reviews ( id )")
      .eq("client_id", clientId)
      .eq("status", "delivered"),
    db
      .from("invoices")
      .select("id, invoice_number, amount, payoneer_checkout_url, orders ( order_number )")
      .eq("client_id", clientId)
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    db.from("invoices").select("amount").eq("client_id", clientId).eq("status", "paid"),
    db
      .from("client_subscriptions")
      .select("plan, status, designs_total, designs_used, designs_rolled_over, current_period_end")
      .eq("client_id", clientId)
      .in("status", ["active", "pending", "cancellation_requested"])
      .order("created_at", { ascending: false })
      .limit(1),
    db.from("clients").select("credit_balance").eq("id", clientId).maybeSingle(),
  ]);

  for (const r of [statusRows, recent, unreviewed, unpaid, paid, sub, client]) {
    if (r.error) console.error("[getClientDashboard]", r.error.message);
  }

  const statuses = (statusRows.data ?? []).map((o: any) => o.status);
  const awaitingReview = (unreviewed.data ?? []).filter((o: any) => {
    const r = o.reviews;
    return !r || (Array.isArray(r) && r.length === 0);
  }).length;

  return {
    stats: {
      total: statuses.length,
      active: statuses.filter((s: string) => ACTIVE_ORDER_STATUSES.includes(s)).length,
      delivered: statuses.filter((s: string) => s === "delivered").length,
      totalSpent: (paid.data ?? []).reduce((s: number, i: any) => s + Number(i.amount), 0),
    },
    recentOrders: recent.data ?? [],
    awaitingReview,
    unpaidInvoices: unpaid.data ?? [],
    subscription: sub.data?.[0] ?? null,
    extraCredits: Number(client.data?.credit_balance ?? 0),
  };
}

export async function getServiceTiers() {
  const supabase = createClient();
  const { data } = await supabase
    .from("service_tiers")
    .select("*")
    .eq("is_active", true)
    .order("sort_order");
  return data ?? [];
}

export async function getClientMessages(userId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("messages")
    .select(
      `
      id, body, is_read, created_at, order_id,
      sender:from_user   ( id, full_name, role ),
      recipient:to_user  ( id, full_name, role )
    `
    )
    .or(`from_user.eq.${userId},to_user.eq.${userId}`)
    .order("created_at", { ascending: true })
    .limit(100);
  return data ?? [];
}

export async function getClientInvoices(clientId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("invoices")
    .select(
      `
      id, invoice_number, amount, currency, status, notes,
      payoneer_ref, payoneer_checkout_url, pdf_url, paid_at, created_at,
      orders ( id, order_number, design_name, service_tiers ( label ) )
    `
    )
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

// ── Designer queries ──────────────────────────────────────────

export async function getDesignerProfile(userId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("designers")
    .select(
      "id, avg_turnaround_h, avg_rating, revision_rate, total_orders, completed_orders, specialties"
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return data;

  // designers.avg_turnaround_h is set to 0 at creation and never updated, so
  // derive it from this designer's delivered orders (readable under RLS).
  const turnaround = await getDesignerTurnaroundHours(supabase);
  return { ...data, avg_turnaround_h: turnaround[data.id] ?? data.avg_turnaround_h };
}

export async function getDesignerActiveTasks(designerId: string) {
  const supabase = createClient();
  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, design_name, status, turnaround, price, output_format,
      additional_formats, width_inches, height_inches, color_count,
      stitch_count, placement_notes, admin_notes, sla_deadline, created_at, assigned_at,
      clients ( company_name ),
      service_tiers ( label, category, size_desc, is_big_design ),
      order_files ( id, file_url, file_name, file_type )
    `
    )
    .eq("designer_id", designerId)
    .in("status", ["assigned", "in_progress", "review", "revision"])
    .order("sla_deadline", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("[getDesignerActiveTasks] DB error:", error.message, error.code);
    return [];
  }

  if (!orders?.length) return [];

  const signed = await Promise.all(
    orders.map(async (order: any) => {
      const files = (order.order_files ?? []) as any[];
      const signedFiles = await Promise.all(files.map((f: any) => signFileUrl(f)));
      return { ...order, order_files: signedFiles };
    })
  );

  return signed;
}

export async function getDesignerCompletedOrders(designerId: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, design_name, status, turnaround, price, output_format,
      stitch_count, color_count, placement_notes, delivered_at, created_at,
      clients ( company_name ),
      service_tiers ( label, category, size_desc ),
      reviews ( * ),
      order_files ( id, file_url, file_name, file_type, format )
    `
    )
    .eq("designer_id", designerId)
    .in("status", ["approved", "delivered"])
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("[getDesignerCompletedOrders] DB error:", error.message, error.code);
    return [];
  }

  if (!data?.length) return [];

  // Normalize reviews: PostgREST returns object for one-to-one (UNIQUE FK),
  // but UI expects array. Wrap single review objects in array.
  for (const order of data) {
    if (order.reviews && !Array.isArray(order.reviews)) {
      order.reviews = [order.reviews];
    }
  }

  // Sign files (Supabase Storage + legacy S3 fallback) — same as getDesignerActiveTasks
  const signed = await Promise.all(
    data.map(async (order: any) => {
      const files = (order.order_files ?? []) as any[];
      const signedFiles = await Promise.all(files.map((f: any) => signFileUrl(f)));
      return { ...order, order_files: signedFiles };
    })
  );

  // Sort in-memory: approved orders may have null delivered_at, fallback to created_at
  signed.sort((a: any, b: any) => {
    const dateA = a.delivered_at || a.created_at;
    const dateB = b.delivered_at || b.created_at;
    return new Date(dateB).getTime() - new Date(dateA).getTime();
  });

  return signed;
}

export async function getDesignerMessages(userId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("messages")
    .select(
      `
      id, body, is_read, created_at, order_id,
      sender:from_user   ( id, full_name, role ),
      recipient:to_user  ( id, full_name, role )
    `
    )
    .or(`from_user.eq.${userId},to_user.eq.${userId}`)
    .order("created_at", { ascending: true })
    .limit(200);
  return data ?? [];
}

/**
 * Everything the Plans page shows. Throws when a read fails: an empty answer
 * would offer "Choose Your Plan" to someone who already pays for one.
 */
export async function getClientPlans(clientId: string) {
  const supabase = createAdminClient();
  const must = <T>({ data, error }: { data: T; error: any }): T => {
    if (error) throw new Error(`[getClientPlans] ${error.message}`);
    return data;
  };
  const [client, subs, invoices, prices] = await Promise.all([
    supabase.from("clients").select("id, credit_balance").eq("id", clientId).single().then(must),
    supabase
      .from("client_subscriptions")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(50)
      .then(must),
    supabase
      .from("invoices")
      .select("id, client_id, invoice_number, amount, status, notes, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(must),
    loadPlanPrices(supabase),
  ]);
  const sub = subs?.find((s: any) => LIVE_SUB_STATUSES.includes(s.status)) ?? null;
  // Only an active plan shows how many orders it covered.
  const orders =
    sub?.status === "active"
      ? await supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("client_id", clientId)
          .gte("created_at", sub.current_period_start)
      : null;
  if (orders?.error) console.error("[getClientPlans] order count:", orders.error.message);
  return {
    profile: client,
    subscription: sub,
    history: (subs ?? []).slice(0, 20),
    invoices: invoices ?? [],
    orderCount: orders?.count ?? 0,
    prices,
  };
}

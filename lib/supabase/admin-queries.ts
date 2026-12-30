// @ts-nocheck
/**
 * Admin Portal — Server-side data fetching functions.
 * All functions use the server Supabase client (respects RLS).
 * Called from Server Components — no "use client".
 */
import { createClient } from "@/lib/supabase/server";
import { computeRevisionRates } from "@/lib/designer-stats";
import {
  extractS3Key,
  isS3Key,
  normalizeStoragePath,
  signLegacyS3,
  signStorageUrl,
} from "@/lib/storage";

// ── Shared helper ────────────────────────────────────────────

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

// ── Dashboard stats ───────────────────────────────────────────

export async function getAdminStats() {
  const supabase = createClient();
  const now = new Date();
  const mtdStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
  const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).toISOString();

  const [
    { count: ordersMTD },
    { count: ordersPrev },
    { data: revMTD },
    { data: revPrev },
    { count: totalClients },
    { data: openOrders },
    { data: ratingData },
    { data: weeklyData },
  ] = await Promise.all([
    supabase.from("orders").select("*", { count: "exact", head: true }).gte("created_at", mtdStart),
    supabase
      .from("orders")
      .select("*", { count: "exact", head: true })
      .gte("created_at", prevStart)
      .lte("created_at", prevEnd),
    supabase.from("invoices").select("amount").eq("status", "paid").gte("paid_at", mtdStart),
    supabase
      .from("invoices")
      .select("amount")
      .eq("status", "paid")
      .gte("paid_at", prevStart)
      .lte("paid_at", prevEnd),
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase
      .from("orders")
      .select("status")
      .in("status", ["submitted", "assigned", "in_progress", "review", "revision", "approved"]),
    supabase.from("reviews").select("stars"),
    supabase
      .from("orders")
      .select("created_at")
      .gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
  ]);

  const revenue_mtd = revMTD?.reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const revenue_prev = revPrev?.reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const avg_rating = ratingData?.length
    ? ratingData.reduce((s, r) => s + r.stars, 0) / ratingData.length
    : 0;

  const open_by_status: Record<string, number> = {};
  for (const o of openOrders ?? []) {
    open_by_status[o.status] = (open_by_status[o.status] ?? 0) + 1;
  }

  // Build weekly bar data (last 7 days)
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    const label = days[d.getDay()];
    const count =
      weeklyData?.filter((o) => new Date(o.created_at).toDateString() === d.toDateString())
        .length ?? 0;
    return { day: label, orders: count };
  });

  return {
    orders_mtd: ordersMTD ?? 0,
    orders_prev: ordersPrev ?? 0,
    revenue_mtd,
    revenue_prev,
    active_clients: totalClients ?? 0,
    open_by_status,
    avg_rating: Math.round(avg_rating * 10) / 10,
    total_reviews: ratingData?.length ?? 0,
    weekly,
  };
}

export async function getAdminOrderById(id: string) {
  const supabase = createClient();
  const { data: order, error } = await supabase
    .from("orders")
    .select(
      `
      *,
      clients ( *, users ( * ) ),
      designers ( *, users ( * ) ),
      service_tiers ( * ),
      order_files ( *, users ( full_name, avatar_url ) ),
      invoices ( * ),
      reviews ( * )
    `
    )
    .eq("id", id)
    .single();

  if (error || !order) return { data: null, error };

  // Generate signed URLs (service-role storage client bypasses RLS)
  const files = (order.order_files ?? []) as any[];
  const signedFiles = await Promise.all(files.map((f: any) => signFileUrl(f)));

  return { data: { ...order, order_files: signedFiles }, error: null };
}
/**
 * Average hours from assignment to delivery per designer, computed from the
 * orders themselves. designers.avg_turnaround_h is written once (0, when the
 * designer is created) and never updated, so every designer showed "0.0h".
 * Falls back to completed_at / created_at for orders missing a timestamp.
 */
export async function getDesignerTurnaroundHours(
  supabase: ReturnType<typeof createClient>
): Promise<Record<string, number>> {
  const { data } = await supabase
    .from("orders")
    .select("designer_id, assigned_at, created_at, completed_at, delivered_at")
    .eq("status", "delivered")
    .not("designer_id", "is", null);

  const sums: Record<string, { h: number; n: number }> = {};
  for (const o of data ?? []) {
    const end = o.delivered_at ?? o.completed_at;
    const start = o.assigned_at ?? o.created_at;
    if (!end || !start) continue;
    const h = (new Date(end).getTime() - new Date(start).getTime()) / 3_600_000;
    if (!Number.isFinite(h) || h < 0) continue;
    const s = (sums[o.designer_id] ??= { h: 0, n: 0 });
    s.h += h;
    s.n += 1;
  }
  const out: Record<string, number> = {};
  for (const [id, s] of Object.entries(sums)) out[id] = Math.round((s.h / s.n) * 10) / 10;
  return out;
}

/**
 * Live revision rate (%) per designer id, from orders + audit_logs.
 * audit_logs is admin-read only under RLS, so call this from admin pages.
 * Returns {} on any read error so callers fall back to the stored column.
 */
export async function getDesignerRevisionRates(
  supabase: ReturnType<typeof createClient>
): Promise<Record<string, number>> {
  const db = supabase as any;
  const [orders, requested, staffSent] = await Promise.all([
    db.from("orders").select("id, designer_id, status").not("designer_id", "is", null),
    db
      .from("audit_logs")
      .select("entity_id")
      .eq("entity", "orders")
      .eq("action", "revision_requested"),
    db
      .from("audit_logs")
      .select("entity_id")
      .eq("entity", "orders")
      .like("action", "order_status:%→revision"),
  ]);
  const failed = orders.error ?? requested.error ?? staffSent.error;
  if (failed) {
    console.error("[getDesignerRevisionRates]", failed.message);
    return {};
  }
  const revisedIds = [...(requested.data ?? []), ...(staffSent.data ?? [])]
    .map((r: { entity_id: string | null }) => r.entity_id)
    .filter(Boolean) as string[];
  return computeRevisionRates(orders.data ?? [], revisedIds);
}

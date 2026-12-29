/**
 * Revision rate per designer, worked out from orders and the audit trail.
 *
 * designers.revision_rate is never written, so it reads 0% for everyone.
 * Revisions are recorded in audit_logs instead ("revision_requested" from
 * the client flow, "order_status:<from>→revision" from the staff flow).
 *
 * Rate = orders sent back at least once / orders whose work was handed in
 * (reached review, delivered or revision, or was sent back at some point).
 */
export interface RevisionOrder {
  id: string;
  designer_id: string | null;
  status: string;
}

const HANDED_IN = new Set(["review", "delivered", "revision"]);

export function computeRevisionRates(
  orders: RevisionOrder[],
  revisedOrderIds: Iterable<string>
): Record<string, number> {
  const revised = new Set(revisedOrderIds);
  const tally: Record<string, { handedIn: number; revised: number }> = {};

  for (const o of orders) {
    if (!o.designer_id) continue;
    const wasRevised = revised.has(o.id);
    if (!wasRevised && !HANDED_IN.has(o.status)) continue;
    const t = (tally[o.designer_id] ??= { handedIn: 0, revised: 0 });
    t.handedIn += 1;
    if (wasRevised) t.revised += 1;
  }

  const out: Record<string, number> = {};
  for (const [id, t] of Object.entries(tally)) {
    out[id] = Math.round((t.revised / t.handedIn) * 1000) / 10;
  }
  return out;
}

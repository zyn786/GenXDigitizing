// @ts-nocheck
/**
 * Cron job monitoring — logs success/failure + alerts admins on failure.
 * Alerts include push notifications via notifyRole("admin", ...).
 *
 * Usage in cron routes:
 *   const monitor = createCronMonitor("subscription-renewal");
 *   // ... do work ...
 *   return monitor.success({ renewed: 5 });
 */

/** The same job failing again is told once in this time. */
const REPEAT_MS = 6 * 3_600_000;

export function createCronMonitor(jobName: string) {
  const startTime = Date.now();
  async function alertAdmins(message: string) {
    try {
      const title = `Cron Alert: ${jobName}`;
      // A job that runs every ten minutes must not send an alert every ten minutes.
      const { createAdminClient } = await import("@/lib/supabase/server");
      const { count } = await createAdminClient()
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("title", title)
        .gte("created_at", new Date(Date.now() - REPEAT_MS).toISOString());
      if (count) return;
      const { notifyRole } = await import("@/lib/notify-helpers");
      await notifyRole("admin", {
        type: "system",
        title,
        body: message,
        action_url: "/admin/subscriptions",
      });
    } catch (e) {
      console.error(`[cron-monitor] Failed to alert admins:`, e);
    }
  }

  return {
    success(data: Record<string, unknown>) {
      const ms = Date.now() - startTime;
      console.log(`[cron] ${jobName}: OK in ${ms}ms`, data);
      return Response.json({ ok: true, job: jobName, ...data, ms }, { status: 200 });
    },

    async error(err: unknown) {
      const ms = Date.now() - startTime;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[cron] ${jobName}: FAILED in ${ms}ms:`, msg);
      // Waited for: the server may stop as soon as the answer is sent.
      await alertAdmins(`Cron "${jobName}" failed after ${ms}ms: ${msg}`);
      return Response.json({ ok: false, job: jobName, error: msg, ms }, { status: 500 });
    },
  };
}

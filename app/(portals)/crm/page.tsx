// @ts-nocheck
export const dynamic = "force-dynamic";

import Link from "next/link";
import { ArrowUpRight, Target, TrendingUp, Trophy, Users } from "lucide-react";
import { getAdminUser } from "@/lib/supabase/get-user";
import { getCRMLeads, getCRMStats } from "@/lib/supabase/crm-queries";
import { getAttentionReport, type AttentionReport } from "@/lib/supabase/attention";
import { Topbar } from "@/components/portals/Topbar";
import { AttentionPanel } from "../admin/AttentionPanel";
import { formatRelative } from "@/lib/utils";

/**
 * CRM home. This route used to redirect straight to Contacts, so the sales
 * team had no single place showing what to do next. It now leads with the same
 * "Needs attention" list the admin dashboard uses, then the pipeline.
 */

const STAGES = [
  { key: "lead", label: "New lead", color: "#2563EB" },
  { key: "contacted", label: "Contacted", color: "#0EA5E9" },
  { key: "quote_sent", label: "Quote sent", color: "#F97316" },
  { key: "negotiation", label: "Negotiation", color: "#D97706" },
  { key: "won", label: "Won", color: "#16A34A" },
  { key: "lost", label: "Lost", color: "#94A3B8" },
] as const;
const OPEN = new Set(["lead", "contacted", "quote_sent", "negotiation"]);
const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s]));

/**
 * CRM staff cannot open /admin/* (middleware sends them back to /crm), so
 * alerts that point there are re-pointed or dropped for them. Admins keep all.
 */
function forRole(report: AttentionReport, role: string): AttentionReport {
  if (role === "admin") return report;
  return {
    ...report,
    counts: { ...report.counts, ordersAtRisk: 0 },
    alerts: report.alerts
      .filter((a) => !a.href.startsWith("/admin/orders"))
      .map((a) => (a.href.startsWith("/admin/clients") ? { ...a, href: "/crm/contacts" } : a)),
  };
}

export default async function CRMHomePage() {
  const user = await getAdminUser();
  const [leads, stats, attention] = await Promise.all([
    getCRMLeads(),
    getCRMStats(),
    getAttentionReport().catch((err) => {
      console.error("[crm] attention report failed:", err);
      return {
        counts: {
          newLeadsToday: 0,
          unansweredLeads: 0,
          quotesAwaitingReply: 0,
          followUpsDue: 0,
          ordersAtRisk: 0,
          deliveredToday: 0,
        },
        alerts: [],
        degraded: "attention report unavailable",
      } as AttentionReport;
    }),
  ]);

  const now = Date.now();
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const byStage: Record<string, number> = {};
  let openValue = 0;
  for (const l of leads as any[]) {
    byStage[l.stage] = (byStage[l.stage] ?? 0) + 1;
    if (OPEN.has(l.stage)) openValue += Number(l.deal_value ?? 0);
  }
  const newThisWeek = (leads as any[]).filter(
    (l) => new Date(l.created_at).getTime() >= weekAgo
  ).length;
  const open = STAGES.filter((s) => OPEN.has(s.key)).reduce((n, s) => n + (byStage[s.key] ?? 0), 0);
  const won = byStage.won ?? 0;
  const lost = byStage.lost ?? 0;
  const winRate = won + lost > 0 ? Math.round((won / (won + lost)) * 100) : null;
  const maxStage = Math.max(1, ...STAGES.map((s) => byStage[s.key] ?? 0));
  const latest = (leads as any[]).slice(0, 6);

  const tiles = [
    {
      label: "New this week",
      value: String(newThisWeek),
      sub: "leads created in 7 days",
      icon: <Target size={16} />,
      tint: "#2563EB",
    },
    {
      label: "Open pipeline",
      value: String(open),
      sub:
        openValue > 0 ? `$${openValue.toLocaleString("en-US")} in deals` : "leads still winnable",
      icon: <TrendingUp size={16} />,
      tint: "#F97316",
    },
    {
      label: "Win rate",
      value: winRate === null ? "—" : `${winRate}%`,
      sub: `${won} won · ${lost} lost`,
      icon: <Trophy size={16} />,
      tint: "#16A34A",
    },
    {
      label: "Clients",
      value: String(stats.totalClients),
      sub: "registered",
      icon: <Users size={16} />,
      tint: "#0EA5E9",
    },
  ];

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <>
      <Topbar title="CRM" subtitle={today} user={user} />
      <div className="portal-content" style={{ background: "var(--bg)" }}>
        <AttentionPanel report={forRole(attention, user.role)} />

        {/* Key numbers */}
        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {tiles.map((t) => (
            <div
              key={t.label}
              className="rounded-xl p-3.5 sm:p-4"
              style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
            >
              <div className="mb-2 flex items-center gap-2">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{ background: `${t.tint}14`, color: t.tint }}
                >
                  {t.icon}
                </span>
                <span className="text-[12px] font-medium" style={{ color: "var(--txt2)" }}>
                  {t.label}
                </span>
              </div>
              <div className="font-syne text-2xl font-bold" style={{ color: "var(--txt)" }}>
                {t.value}
              </div>
              <div className="mt-0.5 text-[11px]" style={{ color: "var(--txt3)" }}>
                {t.sub}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          {/* Pipeline by stage */}
          <section
            className="rounded-xl p-4 sm:p-5 lg:col-span-2"
            style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-syne text-sm font-bold" style={{ color: "var(--txt)" }}>
                Pipeline
              </h3>
              <span className="text-[11px]" style={{ color: "var(--txt3)" }}>
                {leads.length} leads
              </span>
            </div>
            <ul className="space-y-3">
              {STAGES.map((s) => {
                const n = byStage[s.key] ?? 0;
                return (
                  <li key={s.key}>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span style={{ color: "var(--txt2)" }}>{s.label}</span>
                      <span className="font-semibold" style={{ color: "var(--txt)" }}>
                        {n}
                      </span>
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full"
                      style={{ background: "var(--border)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(n / maxStage) * 100}%`, background: s.color }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <Link
              href="/crm/leads"
              className="mt-4 inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] no-underline hover:underline"
            >
              Open pipeline <ArrowUpRight size={12} />
            </Link>
          </section>

          {/* Latest leads */}
          <section
            className="overflow-hidden rounded-xl lg:col-span-3"
            style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
          >
            <div className="flex items-center justify-between px-4 pb-3 pt-4 sm:px-5">
              <h3 className="font-syne text-sm font-bold" style={{ color: "var(--txt)" }}>
                Latest leads
              </h3>
              <Link
                href="/crm/leads"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] no-underline hover:underline"
              >
                View all <ArrowUpRight size={12} />
              </Link>
            </div>
            {latest.length === 0 ? (
              <p className="px-5 pb-6 text-[13px]" style={{ color: "var(--txt3)" }}>
                No leads yet. New enquiries from the website and upload wizard land here.
              </p>
            ) : (
              <ul>
                {latest.map((l: any) => {
                  const stage = STAGE_BY_KEY[l.stage] ?? { label: l.stage, color: "#94A3B8" };
                  return (
                    <li key={l.id} style={{ borderTop: "1px solid var(--border)" }}>
                      <Link
                        href="/crm/leads"
                        className="flex items-center gap-3 px-4 py-3 no-underline transition-colors hover:bg-black/[0.02] sm:px-5"
                      >
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate text-[13px] font-semibold"
                            style={{ color: "var(--txt)" }}
                          >
                            {l.contact_name}
                          </span>
                          <span
                            className="block truncate text-[11.5px]"
                            style={{ color: "var(--txt3)" }}
                          >
                            {[l.company, l.source].filter(Boolean).join(" · ") || l.email}
                          </span>
                        </span>
                        <span
                          className="flex-shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                          style={{ background: `${stage.color}1A`, color: stage.color }}
                        >
                          {stage.label}
                        </span>
                        <span
                          className="hidden w-20 flex-shrink-0 text-right text-[11px] sm:block"
                          style={{ color: "var(--txt3)" }}
                        >
                          {formatRelative(l.created_at)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

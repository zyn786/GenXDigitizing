// @ts-nocheck
"use client";
import { Glyph } from "@/components/ui/Glyph";
import { useState } from "react";
import { Star, ChevronDown, ChevronUp } from "lucide-react";
import { formatDate, TURNAROUND_OPTIONS } from "@/lib/utils";
import { PageShell, CardList, EmptyState } from "@/components/ui/Layout";
import { StatRow, StatusPill } from "@/components/portals/Dash";
import { FilterTabs, Tag } from "@/components/portals/ListTools";

type Order = any;

export function DesignerCompletedClient({
  orders,
  profile,
  designerName,
  designerAvatar,
}: {
  orders: Order[];
  profile: any;
  designerName: string;
  designerAvatar?: string;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setExpanded((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const completed = profile?.completed_orders ?? orders.length;
  const avgRating = profile?.avg_rating ? Number(profile.avg_rating).toFixed(1) : null;
  const avgTurnaround = profile?.avg_turnaround_h
    ? Number(profile.avg_turnaround_h).toFixed(1)
    : null;
  const revisionRate = profile?.revision_rate ? Number(profile.revision_rate).toFixed(0) : null;

  const counts = {
    all: orders.length,
    approved: orders.filter((o: Order) => o.status === "approved").length,
    delivered: orders.filter((o: Order) => o.status === "delivered").length,
    fiveStar: orders.filter((o: Order) => o.reviews?.[0]?.stars >= 5).length,
  };

  let filtered = orders;
  if (filter === "approved") filtered = orders.filter((o: Order) => o.status === "approved");
  else if (filter === "delivered") filtered = orders.filter((o: Order) => o.status === "delivered");
  else if (filter === "fiveStar")
    filtered = orders.filter((o: Order) => o.reviews?.[0]?.stars >= 5);

  return (
    <PageShell>
      <StatRow
        className="mb-4"
        stats={[
          { label: "Completed", value: String(completed) },
          { label: "Rating", value: avgRating ?? "—" },
          { label: "Average time", value: avgTurnaround ? `${avgTurnaround}h` : "—" },
          { label: "Sent back", value: revisionRate !== null ? `${revisionRate}%` : "—" },
        ]}
      />

      <div className="mb-4">
        <FilterTabs
          label="Filter finished jobs"
          value={filter}
          onChange={setFilter}
          tabs={[
            { key: "all", label: "All", count: counts.all },
            { key: "approved", label: "Approved", count: counts.approved },
            { key: "delivered", label: "Delivered", count: counts.delivered },
            { key: "fiveStar", label: "Rated 5 stars", count: counts.fiveStar },
          ]}
        />
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon="🏁"
          title="No completed jobs yet"
          description="Finished orders will appear here"
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon="🔍" title="No matching jobs" description="Try a different filter" />
      ) : (
        <CardList>
          {filtered.map((o: Order) => {
            const isOpen = expanded.has(o.id);
            const r = o.reviews?.[0];
            const t = TURNAROUND_OPTIONS[o.turnaround] ?? TURNAROUND_OPTIONS.standard;
            const statusColor = o.status === "approved" ? "#06B6D4" : "#10B981";
            return (
              <CardList.Item
                key={o.id}
                id={o.id}
                expanded={isOpen}
                onToggle={toggle}
                accentColor={statusColor}
                header={
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--txt)]">
                          {o.order_number}
                        </span>
                        <StatusPill status={o.status} />
                        {(o.turnaround === "rush" || o.turnaround === "urgent") && (
                          <Tag tone="amber">{t.label}</Tag>
                        )}
                      </div>
                      <h3 className="mb-1 text-sm font-semibold" style={{ color: "var(--txt)" }}>
                        {o.design_name || o.clients?.company_name || o.order_number}
                      </h3>
                      <div
                        className="flex flex-wrap items-center gap-3 text-xs"
                        style={{ color: "var(--txt2)" }}
                      >
                        <span>{o.service_tiers?.label ?? ""}</span>
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-2xs"
                          style={{ background: "var(--elevated)", color: "var(--txt3)" }}
                        >
                          {o.output_format}
                        </span>
                        {r && (
                          <span
                            className="inline-flex items-center gap-1"
                            style={{ color: "#D97706" }}
                          >
                            <Star size={10} fill="#D97706" /> {r.stars}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-3">
                      <span className="hidden text-2xs sm:inline" style={{ color: "var(--txt3)" }}>
                        {o.delivered_at
                          ? formatDate(o.delivered_at, { month: "short", day: "numeric" })
                          : ""}
                      </span>
                      {isOpen ? (
                        <ChevronUp size={16} style={{ color: "var(--txt3)" }} />
                      ) : (
                        <ChevronDown size={16} style={{ color: "var(--txt3)" }} />
                      )}
                    </div>
                  </div>
                }
              >
                {/* Expanded detail */}
                <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-2xs font-semibold" style={{ color: "var(--txt3)" }}>
                      Order Details
                    </p>
                    {[
                      ["Design", o.design_name || "—"],
                      ["Service", o.service_tiers?.label],
                      ["Size", o.service_tiers?.size_desc],
                      ["Stitches", o.stitch_count ? o.stitch_count.toLocaleString() : "—"],
                      ["Format", o.output_format],
                      ["Colors", o.color_count ?? "—"],
                    ].map(([l, v]) => (
                      <div
                        key={l}
                        className="flex justify-between py-1.5 text-xs"
                        style={{ borderBottom: "1px solid var(--border)" }}
                      >
                        <span style={{ color: "var(--txt3)" }}>{l}</span>
                        <span style={{ color: "var(--txt)", fontWeight: 500 }}>{v ?? "—"}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <p className="mb-2 text-2xs font-semibold" style={{ color: "var(--txt3)" }}>
                      Timeline
                    </p>
                    {[
                      [
                        "Delivered",
                        o.delivered_at
                          ? formatDate(o.delivered_at, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "—",
                      ],
                      ["Turnaround", `${t.icon} ${t.label}`],
                      [
                        "Created",
                        o.created_at
                          ? formatDate(o.created_at, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "—",
                      ],
                    ].map(([l, v]) => (
                      <div
                        key={l}
                        className="flex justify-between py-1.5 text-xs"
                        style={{ borderBottom: "1px solid var(--border)" }}
                      >
                        <span style={{ color: "var(--txt3)" }}>{l}</span>
                        <span style={{ color: "var(--txt)", fontWeight: 500 }}>{v ?? "—"}</span>
                      </div>
                    ))}
                    {r && (
                      <div
                        className="mt-3 rounded-xl p-3"
                        style={{
                          background: "rgba(245,158,11,0.06)",
                          border: "1px solid rgba(245,158,11,0.18)",
                        }}
                      >
                        <p className="mb-2 text-2xs font-semibold" style={{ color: "#92400E" }}>
                          Client Review
                        </p>
                        <div className="mb-1 flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((i) => (
                            <Star
                              key={i}
                              size={14}
                              fill={i <= r.stars ? "#D97706" : "none"}
                              style={{ color: i <= r.stars ? "#D97706" : "var(--border2)" }}
                            />
                          ))}
                        </div>
                        {r.text && (
                          <p
                            className="mt-1.5 text-xs italic leading-relaxed"
                            style={{ color: "var(--txt2)" }}
                          >
                            "{r.text}"
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {o.order_files?.length > 0 && (
                  <div className="pt-3" style={{ borderTop: "1px solid var(--border)" }}>
                    <p className="mb-2 text-2xs font-semibold" style={{ color: "var(--txt3)" }}>
                      Files ({o.order_files.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {o.order_files.map((f: any) => (
                        <span
                          key={f.id}
                          className="rounded-lg px-2 py-1 text-2xs font-medium"
                          style={{
                            background:
                              f.file_type === "output"
                                ? "rgba(16,185,129,0.08)"
                                : "rgba(37,99,235,0.06)",
                            color: f.file_type === "output" ? "#047857" : "#1D4ED8",
                            border: `1px solid ${f.file_type === "output" ? "rgba(16,185,129,0.20)" : "rgba(37,99,235,0.18)"}`,
                          }}
                        >
                          <Glyph e={f.file_type === "output" ? "📎 " : "🖼 "} />
                          {f.file_name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </CardList.Item>
            );
          })}
        </CardList>
      )}
    </PageShell>
  );
}

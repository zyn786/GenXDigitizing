"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Topbar } from "@/components/portals/Topbar";
import { cn } from "@/lib/utils";
import type { AuthUser } from "@/types";

/**
 * What a portal page looks like before its data is there. The menu and the top
 * bar are already on screen, so only the part below them is drawn, in the shape
 * of the page that is coming, and nothing jumps when it arrives.
 */

const CARD = "overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]";
const TIMES = (n: number) => Array.from({ length: n }, (_, i) => i);

function Bar({ className }: { className?: string }) {
  return <span className={cn("block h-3 rounded bg-[var(--border)]", className)} />;
}

const BUTTON = "h-10 flex-shrink-0 rounded-lg";

function Tabs({ n = 5 }: { n?: number }) {
  return (
    <div className="flex gap-1.5 overflow-hidden">
      {TIMES(n).map((i) => (
        <Bar key={i} className={cn(BUTTON, i % 2 ? "w-28" : "w-20")} />
      ))}
    </div>
  );
}

/** Search box, a button beside it and the filters below. */
function Toolbar({ button = true, tabs = 5 }: { button?: boolean; tabs?: number }) {
  return (
    <div className="mb-5 space-y-4">
      <div className="flex gap-2">
        <span className="block h-11 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)]" />
        {button && <Bar className="h-11 w-28 flex-shrink-0 rounded-lg" />}
      </div>
      <Tabs n={tabs} />
    </div>
  );
}

function PanelTitle({ link }: { link?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-4 sm:px-5">
      <Bar className="h-3.5 w-32" />
      {link && <Bar className="w-16" />}
    </div>
  );
}

/** Lines of a list: an optional picture, two lines of text, and what is on the right. */
function Rows({
  n = 6,
  picture,
  right = "w-20",
  children,
}: {
  n?: number;
  picture?: string;
  right?: string;
  children?: ReactNode;
}) {
  return (
    <div className={CARD}>
      {children}
      <div
        className={cn(
          "divide-y divide-[var(--border)]",
          children && "border-t border-[var(--border)]"
        )}
      >
        {TIMES(n).map((i) => (
          <div key={i} className="flex min-h-[68px] items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5">
            {picture && <Bar className={cn("flex-shrink-0", picture)} />}
            <div className="min-w-0 flex-1 space-y-2">
              <Bar
                className={cn("h-3.5", i % 3 === 0 ? "w-3/5 max-w-[280px]" : "w-2/5 max-w-[200px]")}
              />
              <Bar className={i % 2 ? "w-4/5 max-w-[320px]" : "w-1/2 max-w-[240px]"} />
            </div>
            <Bar className={cn("h-8 flex-shrink-0 rounded-lg", right)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Stats({ n = 4 }: { n?: number }) {
  return (
    <div
      className={cn(
        "grid gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)]",
        n === 3 ? "grid-cols-3" : "grid-cols-2 lg:grid-cols-4"
      )}
    >
      {TIMES(n).map((i) => (
        <div key={i} className="space-y-3 bg-[var(--surface)] px-4 py-4 sm:px-5">
          <Bar className="w-3/4 max-w-[96px]" />
          <Bar className="h-6 w-1/2 max-w-[72px]" />
        </div>
      ))}
    </div>
  );
}

function Fields({ n = 3 }: { n?: number }) {
  return (
    <div className={CARD}>
      <PanelTitle />
      <div className="space-y-5 px-4 pb-5 sm:px-5">
        {TIMES(n).map((i) => (
          <div key={i}>
            <Bar className="mb-2.5 w-24" />
            <span className="block h-11 rounded-lg border border-[var(--border)]" />
          </div>
        ))}
        <Bar className={cn(BUTTON, "w-32")} />
      </div>
    </div>
  );
}

/** A client's order: name, price and the four steps. */
function OrderCards({ n = 4 }: { n?: number }) {
  return (
    <div className="space-y-3">
      {TIMES(n).map((i) => (
        <div key={i} className={cn(CARD, "space-y-4 p-4 sm:p-5")}>
          <div className="flex justify-between gap-4">
            <div className="flex-1 space-y-2.5">
              <Bar className={cn("h-3.5", i % 2 ? "w-1/3" : "w-1/2 max-w-[260px]")} />
              <Bar className="w-3/5 max-w-[220px]" />
            </div>
            <Bar className="h-4 w-10" />
          </div>
          <div className="grid grid-cols-4 gap-1">
            {TIMES(4).map((k) => (
              <Bar key={k} className="h-1" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function OrderDetail() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Bar className={cn(BUTTON, "w-10")} />
        <div className="flex-1 space-y-2.5">
          <Bar className="h-5 w-40" />
          <Bar className="w-56 max-w-full" />
        </div>
        <Bar className="h-5 w-12" />
      </div>
      <div className={cn(CARD, "flex flex-col gap-4 p-4 sm:flex-row sm:justify-between sm:p-5")}>
        <div className="space-y-2.5">
          <Bar className="h-3.5 w-44" />
          <Bar className="w-64 max-w-full" />
        </div>
        <Bar className="h-11 rounded-lg sm:w-48" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Rows n={6} right="h-3 w-24 rounded">
          <PanelTitle />
        </Rows>
        <Fields n={1} />
      </div>
    </div>
  );
}

const LIST = (
  <>
    <Toolbar />
    <Rows />
  </>
);

/** Tabs on the left and the main button on the right, as on pages without a search box. */
function Head({ tabs = 4 }: { tabs?: number }) {
  return (
    <div className="mb-4 flex flex-col-reverse gap-3 md:flex-row md:items-center md:justify-between">
      {tabs ? <Tabs n={tabs} /> : <span />}
      <Bar className={cn(BUTTON, "w-32 self-end md:self-auto")} />
    </div>
  );
}

const NOTICES = (
  <div className="mx-auto max-w-[900px]">
    <Head tabs={5} />
    <Bar className="mb-3 ml-1 w-16" />
    <Rows n={2} right="h-3 w-14 rounded" />
    <Bar className="mb-3 ml-1 mt-5 w-20" />
    <Rows n={5} right="h-3 w-14 rounded" />
  </div>
);

const SETTINGS = (
  <div className="mx-auto max-w-[1000px]">
    <Tabs n={3} />
    <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      <Fields n={2} />
      <Fields n={2} />
    </div>
  </div>
);

const PAGES: Record<string, { title: string; body: ReactNode }> = {
  "/admin": {
    title: "Dashboard",
    body: (
      <div className="space-y-5">
        <Rows n={5} right="w-24">
          <PanelTitle link />
        </Rows>
        <div className={CARD}>
          <PanelTitle link />
          <div className="grid grid-cols-2 gap-px border-t border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">
            {TIMES(6).map((i) => (
              <div
                key={i}
                className="flex items-center gap-4 bg-[var(--surface)] px-4 py-4 sm:px-5"
              >
                <Bar className="h-6 w-4 flex-shrink-0" />
                <Bar className="w-3/5 max-w-[96px]" />
              </div>
            ))}
          </div>
        </div>
        <Stats />
      </div>
    ),
  },
  "/admin/orders": {
    title: "Order Management",
    body: (
      <>
        <Toolbar button={false} tabs={6} />
        <Rows n={7} right="w-28" />
      </>
    ),
  },
  "/admin/email": {
    title: "Email",
    body: (
      <>
        <Toolbar tabs={6} />
        <div className={cn(CARD, "grid md:grid-cols-[340px_minmax(0,1fr)]")}>
          <div className="divide-y divide-[var(--border)] md:border-r md:border-[var(--border)]">
            {TIMES(7).map((i) => (
              <div key={i} className="space-y-2.5 px-4 py-4 sm:px-5">
                <div className="flex justify-between">
                  <Bar className="w-32" />
                  <Bar className="w-12" />
                </div>
                <Bar className={i % 2 ? "w-3/5" : "w-2/5"} />
                <Bar className="w-11/12" />
              </div>
            ))}
          </div>
        </div>
      </>
    ),
  },
  "/admin/leads": { title: "Leads", body: LIST },
  "/admin/invoices": {
    title: "Invoices",
    body: (
      <>
        <Bar className="mb-4 w-48" />
        <Toolbar button={false} tabs={3} />
        <Rows n={7} right="w-24" />
      </>
    ),
  },
  "/admin/clients": {
    title: "Clients",
    body: (
      <>
        <Toolbar tabs={4} />
        <Rows picture="h-10 w-10 rounded-full" right="h-3 w-16 rounded" />
      </>
    ),
  },
  "/admin/designers": {
    title: "Designers",
    body: (
      <>
        <Head tabs={0} />
        <Rows n={4} picture="h-10 w-10 rounded-full" right="h-3 w-16 rounded" />
      </>
    ),
  },
  "/admin/reviews": {
    title: "Reviews",
    body: (
      <>
        <Head tabs={5} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TIMES(4).map((i) => (
            <div key={i} className={cn(CARD, "space-y-4 p-5")}>
              <Bar className="w-20" />
              <Bar className="h-3.5 w-4/5" />
              <Bar className="w-2/5" />
            </div>
          ))}
        </div>
      </>
    ),
  },
  "/admin/pricing": {
    title: "Pricing",
    body: (
      <div className="space-y-5">
        <Bar className="w-80 max-w-full" />
        {[3, 2, 3].map((n, i) => (
          <Rows key={i} n={n} right="h-10 w-36">
            <PanelTitle />
          </Rows>
        ))}
      </div>
    ),
  },
  "/admin/subscriptions": {
    title: "Subscriptions",
    body: (
      <div className="space-y-5">
        <Rows n={2} right="w-28" />
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
          <Fields n={1} />
          <Fields n={1} />
        </div>
        <Stats />
      </div>
    ),
  },
  "/admin/coupons": {
    title: "Coupons",
    body: (
      <>
        <Head tabs={0} />
        <Rows n={4} right="w-28" />
      </>
    ),
  },
  "/admin/portfolio": {
    title: "Portfolio",
    body: (
      <>
        <Head tabs={5} />
        <Rows picture="h-20 w-16 rounded-lg" right="hidden w-28 sm:block" />
      </>
    ),
  },
  "/admin/blog": {
    title: "Blog",
    body: (
      <>
        <Head />
        <Rows n={4} picture="h-16 w-24 rounded-lg sm:h-20 sm:w-32" right="hidden w-28 sm:block" />
      </>
    ),
  },
  "/admin/reports": {
    title: "Reports",
    body: (
      <div className="space-y-4">
        <Stats />
        <div className={CARD}>
          <PanelTitle />
          <div className="flex h-[210px] items-end gap-2 px-5 pb-5 sm:gap-6">
            {[30, 55, 40, 80, 45, 65, 35, 90, 50, 70, 40, 60].map((h, i) => (
              <span
                key={i}
                className="block flex-1 rounded-t bg-[var(--border)]"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TIMES(2).map((i) => (
            <Rows key={i} n={3} right="h-3 w-10 rounded">
              <PanelTitle link />
            </Rows>
          ))}
        </div>
      </div>
    ),
  },
  "/admin/settings": { title: "Settings", body: SETTINGS },
  "/admin/notifications": { title: "Notifications", body: NOTICES },

  "/client": {
    title: "Dashboard",
    body: (
      <div className="space-y-4">
        <div className={cn(CARD, "flex items-center gap-4 p-5")}>
          <Bar className="h-14 w-14 flex-shrink-0 rounded-full" />
          <div className="flex-1 space-y-3">
            <Bar className="h-5 w-3/5 max-w-[220px]" />
            <Bar className="w-2/5 max-w-[180px]" />
          </div>
          <Bar className="hidden h-11 w-36 rounded-lg sm:block" />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Rows n={4} right="h-3 w-12 rounded">
            <PanelTitle link />
          </Rows>
          <Rows n={3} right="h-3 w-12 rounded">
            <PanelTitle />
          </Rows>
        </div>
      </div>
    ),
  },
  "/client/my-orders": {
    title: "My Orders",
    body: (
      <>
        <Head tabs={3} />
        <OrderCards />
      </>
    ),
  },
  "/client/invoices": {
    title: "Invoices",
    body: (
      <div className="space-y-4">
        <Bar className="h-4 w-20" />
        <Fields n={2} />
        <Rows n={3} />
      </div>
    ),
  },
  "/client/new-order": {
    title: "New Order",
    body: (
      <div className="mx-auto max-w-[720px] space-y-4">
        <Bar className="h-5" />
        <div className={cn(CARD, "space-y-5 p-4 sm:p-5")}>
          {TIMES(2).map((i) => (
            <div key={i}>
              <Bar className="mb-2.5 w-32" />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {TIMES(3).map((k) => (
                  <span
                    key={k}
                    className="block h-14 rounded-lg border border-[var(--border)] sm:h-24"
                  />
                ))}
              </div>
            </div>
          ))}
          <Bar className="h-12 rounded-lg" />
        </div>
      </div>
    ),
  },
  "/client/subscribe": {
    title: "Plans & Billing",
    body: (
      <div className="mx-auto max-w-[1000px] space-y-5">
        <div className={cn(CARD, "space-y-4 p-5")}>
          <Bar className="h-4 w-1/2 max-w-[200px]" />
          <Bar className="h-2.5" />
          <Bar className={cn(BUTTON, "w-28")} />
        </div>
        <Rows n={4}>
          <PanelTitle link />
        </Rows>
      </div>
    ),
  },
  "/client/my-reviews": {
    title: "My Reviews",
    body: (
      <div className={cn(CARD, "mx-auto max-w-[860px] divide-y divide-[var(--border)]")}>
        {TIMES(3).map((i) => (
          <div key={i} className="space-y-3.5 p-5">
            <Bar className="h-4 w-24" />
            <Bar className="h-3.5 w-3/5" />
            <Bar className="w-44" />
          </div>
        ))}
      </div>
    ),
  },
  "/client/notifications": { title: "Notifications", body: NOTICES },

  "/designer": {
    title: "My Tasks",
    body: (
      <div className="space-y-4">
        <Bar className="h-4 w-56" />
        {TIMES(3).map((i) => (
          <div key={i} className={cn(CARD, "space-y-3.5 p-5")}>
            <Bar className="w-40" />
            <Bar className="h-4 w-3/5 max-w-[280px]" />
            <Bar className="w-32" />
            <Bar className="h-10 w-40 rounded-lg" />
          </div>
        ))}
        <Stats n={3} />
      </div>
    ),
  },
  "/designer/completed": {
    title: "Completed Jobs",
    body: (
      <div className="space-y-4">
        <Stats />
        <Tabs n={2} />
        <Rows n={4} right="h-3 w-14 rounded" />
      </div>
    ),
  },
  "/designer/upload": { title: "Upload Files", body: <Fields n={4} /> },
  "/designer/settings": {
    title: "Settings",
    body: (
      <div className="space-y-4">
        <Tabs n={2} />
        <Fields n={3} />
      </div>
    ),
  },
  "/designer/notifications": { title: "Notifications", body: NOTICES },
};
PAGES["/designer/tasks"] = PAGES["/designer"];

const ORDER = { title: "Order", body: <OrderDetail /> };
const OTHER = { title: "Loading", body: LIST };

const find = (path: string) => PAGES[path] ?? (/\/(my-)?orders\/[^/]+/.test(path) ? ORDER : OTHER);

/** The part below the top bar, for pages that fetch their list in the browser. */
export function BodySkeleton({ path }: { path: string }) {
  const page = find(path);
  return (
    <div className="portal-content" role="status" aria-label={`Loading ${page.title}`}>
      <div aria-hidden="true" className="page-skeleton">
        {page.body}
      </div>
    </div>
  );
}

export function PageSkeleton() {
  const path = usePathname();
  const role = path.split("/")[1] as AuthUser["role"];
  return (
    <>
      <Topbar title={find(path).title} subtitle="Loading…" user={{ role }} />
      <BodySkeleton path={path} />
    </>
  );
}

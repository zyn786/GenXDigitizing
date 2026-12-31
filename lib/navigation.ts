/**
 * Centralized navigation config — single source of truth.
 *
 * Used by: Sidebar.tsx, Topbar.tsx (MobileSidebarDrawer), MobileBottomNav.tsx
 * NEVER define nav items inline in components. Use this config.
 */

import type { UserRole } from "@/types";

export interface NavItem {
  label: string;
  href: string;
  iconName: string; // lucide-react icon name
  badgeKey?: string; // maps to BadgeProvider counts
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export interface MobileTab {
  href?: string;
  label: string;
  iconName: string;
  badgeKey?: string;
  highlight?: boolean;
}

// ═══════════════════════════════════════════════════════════════
//  SIDEBAR / DRAWER NAVIGATION
// ═══════════════════════════════════════════════════════════════

export const NAV_SECTIONS: Record<UserRole, NavSection[]> = {
  admin: [
    {
      title: "Every day",
      items: [
        { label: "Dashboard", href: "/admin", iconName: "LayoutDashboard" },
        { label: "Orders", href: "/admin/orders", iconName: "FileText", badgeKey: "orders" },
        {
          label: "Messages",
          href: "/admin/messages",
          iconName: "MessageSquare",
          badgeKey: "messages",
        },
        { label: "Leads", href: "/admin/leads", iconName: "TrendingUp" },
        { label: "Invoices", href: "/admin/invoices", iconName: "Receipt", badgeKey: "invoices" },
      ],
    },
    {
      title: "People",
      items: [
        { label: "Clients", href: "/admin/clients", iconName: "Users" },
        { label: "Designers", href: "/admin/designers", iconName: "UserCircle" },
        { label: "Reviews", href: "/admin/reviews", iconName: "Star" },
        { label: "Send Email", href: "/admin/email", iconName: "Mail" },
      ],
    },
    {
      title: "Prices and plans",
      items: [
        { label: "Pricing", href: "/admin/pricing", iconName: "Tag" },
        { label: "Subscriptions", href: "/admin/subscriptions", iconName: "Crown" },
        { label: "Coupons", href: "/admin/coupons", iconName: "Ticket" },
      ],
    },
    {
      title: "Website",
      items: [
        { label: "Portfolio", href: "/admin/portfolio", iconName: "ImageIcon" },
        { label: "Blog", href: "/admin/blog", iconName: "Newspaper" },
      ],
    },
    {
      title: "More",
      items: [
        { label: "Reports", href: "/admin/reports", iconName: "BarChart3" },
        {
          label: "Notifications",
          href: "/admin/notifications",
          iconName: "Bell",
          badgeKey: "notifications",
        },
        { label: "Settings", href: "/admin/settings", iconName: "Settings" },
      ],
    },
  ],
  // Sales staff work inside the admin panel, limited to SALES_PATHS below.
  crm: [
    {
      title: "Every day",
      items: [
        { label: "Leads", href: "/admin/leads", iconName: "TrendingUp" },
        { label: "Clients", href: "/admin/clients", iconName: "Users" },
        {
          label: "Messages",
          href: "/admin/messages",
          iconName: "MessageSquare",
          badgeKey: "messages",
        },
      ],
    },
    {
      title: "More",
      items: [
        { label: "Reviews", href: "/admin/reviews", iconName: "Star" },
        {
          label: "Notifications",
          href: "/admin/notifications",
          iconName: "Bell",
          badgeKey: "notifications",
        },
      ],
    },
  ],
  client: [
    {
      title: "Orders",
      items: [
        { label: "Dashboard", href: "/client", iconName: "LayoutDashboard" },
        { label: "New Order", href: "/client/new-order", iconName: "PlusCircle" },
        { label: "My Orders", href: "/client/my-orders", iconName: "FileText" },
        {
          label: "Messages",
          href: "/client/messages",
          iconName: "MessageSquare",
          badgeKey: "messages",
        },
      ],
    },
    {
      title: "Billing",
      items: [
        { label: "Invoices", href: "/client/invoices", iconName: "Receipt" },
        { label: "Plans", href: "/client/subscribe", iconName: "Crown" },
      ],
    },
    {
      title: "More",
      items: [
        { label: "My Reviews", href: "/client/my-reviews", iconName: "Star" },
        {
          label: "Notifications",
          href: "/client/notifications",
          iconName: "Bell",
          badgeKey: "notifications",
        },
      ],
    },
  ],
  designer: [
    {
      title: "Work",
      items: [
        { label: "My Tasks", href: "/designer/tasks", iconName: "ClipboardList" },
        { label: "Completed", href: "/designer/completed", iconName: "CheckCircle2" },
      ],
    },
    {
      title: "Account",
      items: [
        { label: "Messages", href: "/designer/messages", iconName: "MessageSquare" },
        { label: "Notifications", href: "/designer/notifications", iconName: "Bell" },
        { label: "Settings", href: "/designer/settings", iconName: "Settings" },
      ],
    },
  ],
};

// ═══════════════════════════════════════════════════════════════
//  MOBILE BOTTOM NAV TABS
// ═══════════════════════════════════════════════════════════════

export const MOBILE_TABS: Record<UserRole, MobileTab[]> = {
  admin: [
    { href: "/admin", label: "Home", iconName: "Home" },
    { href: "/admin/orders", label: "Orders", iconName: "ShoppingCart", badgeKey: "orders" },
    { href: "/admin/leads", label: "Leads", iconName: "TrendingUp" },
    { href: "/admin/messages", label: "Messages", iconName: "MessageSquare", badgeKey: "messages" },
    { label: "Menu", iconName: "Menu" },
  ],
  client: [
    { href: "/client", label: "Home", iconName: "Home" },
    { href: "/client/my-orders", label: "My Orders", iconName: "ClipboardList" },
    { href: "/client/new-order", label: "New Order", iconName: "PlusCircle", highlight: true },
    { href: "/client/messages", label: "Messages", iconName: "MessageSquare" },
    { label: "Menu", iconName: "Menu" },
  ],
  crm: [
    { href: "/admin/leads", label: "Leads", iconName: "TrendingUp" },
    { href: "/admin/clients", label: "Clients", iconName: "Users" },
    { href: "/admin/messages", label: "Messages", iconName: "MessageSquare", badgeKey: "messages" },
    { label: "Menu", iconName: "Menu" },
  ],
  designer: [
    { href: "/designer/tasks", label: "My Tasks", iconName: "ClipboardList", badgeKey: "orders" },
    { href: "/designer/completed", label: "Completed", iconName: "CheckCircle2" },
    {
      href: "/designer/messages",
      label: "Messages",
      iconName: "MessageSquare",
      badgeKey: "messages",
    },
    { label: "Menu", iconName: "Menu" },
  ],
};

// ═══════════════════════════════════════════════════════════════
//  PORTAL BRANDING
// ═══════════════════════════════════════════════════════════════

export const PORTAL_COLORS: Record<UserRole, { color: string; light: string; text: string }> = {
  admin: { color: "#3B82F6", light: "rgba(59,130,246,0.10)", text: "#1D4ED8" },
  crm: { color: "#6366F1", light: "rgba(99,102,241,0.10)", text: "#4338CA" },
  client: { color: "#0EA5E9", light: "rgba(14,165,233,0.10)", text: "#0369A1" },
  designer: { color: "#10B981", light: "rgba(16,185,129,0.10)", text: "#047857" },
};

export const PORTAL_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  crm: "Sales",
  client: "Client",
  designer: "Designer",
};

// ═══════════════════════════════════════════════════════════════
//  ACTIVE ROUTE HELPER
// ═══════════════════════════════════════════════════════════════

export function isActiveRoute(pathname: string, href: string, role: string): boolean {
  if (href === `/${role}`) return pathname === href;
  return pathname.startsWith(href);
}

// ═══════════════════════════════════════════════════════════════
//  WHERE EACH ROLE LANDS, AND WHAT SALES STAFF MAY OPEN
// ═══════════════════════════════════════════════════════════════

export const PORTAL_HOME: Record<UserRole, string> = {
  admin: "/admin",
  crm: "/admin/leads",
  client: "/client",
  designer: "/designer",
};

/**
 * The `crm` role (sales staff) used to have its own /crm portal. Its pages now
 * live in the admin panel, and these are the only ones that role may open.
 * Everything else under /admin (orders, invoices, pricing, settings...) stays
 * admin-only. Enforced in middleware.ts and again in PortalLayout.
 */
const SALES_PATHS = [
  "/admin/leads",
  "/admin/clients",
  "/admin/messages",
  "/admin/reviews",
  "/admin/notifications",
];

export function salesCanOpen(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return SALES_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** Request header carrying the path from middleware to PortalLayout. */
export const PORTAL_PATH_HEADER = "x-portal-path";

/**
 * Where a notification should take this user, or null when their role cannot
 * open the page (the notification is still readable; it just is not a link that
 * bounces them back home).
 */
export function notificationHref(
  url: string | null | undefined,
  role: string | undefined
): string | null {
  if (!url) return null;
  if (role !== "crm" || !url.startsWith("/")) return url;
  // Old notifications still say /crm/...; next.config.mjs redirects those.
  if (/^\/(admin|client|designer)(\/|$|\?)/.test(url)) {
    return salesCanOpen(url.split(/[?#]/)[0]) ? url : null;
  }
  return url;
}

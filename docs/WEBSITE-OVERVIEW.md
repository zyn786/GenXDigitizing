# GenX Digitizing — Website Overview

Status as of 2026-12-30. Covers the whole product: the public website, the four
portals, UI/UX, backend, data, security, deployment, the phases of work done so
far, and what is still open.

---

## Contents

1. [What the product is](#1-what-the-product-is)
2. [Tech stack](#2-tech-stack)
3. [Architecture](#3-architecture)
4. [Roles and access](#4-roles-and-access)
5. [UI/UX design system](#5-uiux-design-system)
6. [Public website](#6-public-website)
7. [Client portal](#7-client-portal)
8. [Designer portal](#8-designer-portal)
9. [CRM portal](#9-crm-portal)
10. [Admin portal](#10-admin-portal)
11. [Order lifecycle](#11-order-lifecycle)
12. [Billing: invoices, plans, credits, coupons](#12-billing-invoices-plans-credits-coupons)
13. [Messaging, notifications, email, WhatsApp, AI](#13-messaging-notifications-email-whatsapp-ai)
14. [API reference](#14-api-reference)
15. [Data model](#15-data-model)
16. [Security model](#16-security-model)
17. [Deployment and infrastructure](#17-deployment-and-infrastructure)
18. [Testing and QA](#18-testing-and-qa)
19. [Project phases (history)](#19-project-phases-history)
20. [Current status and open items](#20-current-status-and-open-items)
21. [Runbook](#21-runbook)

---

## 1. What the product is

An embroidery-digitizing service business run as a web app:

- **Customers** upload artwork and order embroidery digitizing (DST and other
  machine formats), vector conversion or patch designs, pay per order or by
  monthly plan, and download finished files.
- **Designers** (digitizers) receive assigned orders, upload output files and
  handle revisions.
- **CRM staff** work the sales pipeline: leads, contacts, chat, reviews.
- **Admins** run everything: orders, pricing, invoices, subscriptions, coupons,
  content, email, reports.

Service categories (`service_cat`): `digitizing`, `vector`, `sewout` (shown as
"Patch Design" in the order wizard).

---

## 2. Tech stack

| Layer                                | Choice                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| Framework                            | Next.js 15.5.31 (App Router), React 18.3.1, TypeScript                               |
| Styling                              | Tailwind CSS 3, CSS variables in `app/globals.css`, tokens in `lib/design-tokens.ts` |
| Fonts                                | Syne (headings) and Inter (body), self-hosted variable woff2 via `next/font/local`   |
| Icons                                | lucide-react 0.446 plus custom `components/ui/Glyph`                                 |
| Forms                                | react-hook-form + zod 4                                                              |
| Charts                               | recharts                                                                             |
| Toasts                               | sonner                                                                               |
| Database / auth / storage / realtime | Supabase (`@supabase/ssr` 0.5, `supabase-js` 2)                                      |
| Email                                | Resend 6 (send, inbound, events)                                                     |
| Payments                             | Payoneer checkout links + signed webhook                                             |
| PDFs                                 | pdfkit (invoice PDFs)                                                                |
| Push                                 | web-push (VAPID)                                                                     |
| Media                                | Cloudinary, AWS S3 SDK (presigned uploads)                                           |
| AI                                   | Anthropic SDK (CRM AI drafts, sales agent)                                           |
| Messaging                            | WhatsApp Cloud API, Meta (Instagram/Messenger) webhooks                              |
| Tests                                | Vitest 5 (548 tests)                                                                 |
| Lint                                 | ESLint 8 + eslint-config-next                                                        |
| Hosting                              | AWS Amplify Gen 3, region ap-southeast-2 (moved from Vercel)                         |

---

## 3. Architecture

```
Browser
  |  public pages (ISR/static)          portal pages (server-rendered, per role)
  v
Next.js on Amplify (OpenNext server function)
  |-- middleware.ts ........ session refresh, role routing, API gates
  |-- app/(marketing) ...... public site
  |-- app/(auth) ........... login, register, password reset
  |-- app/(portals) ........ admin | crm | client | designer
  |-- app/api/* ............ 71 route handlers
  v
Supabase
  |-- Postgres + RLS (41 tables, 69 migrations)
  |-- Auth (email/password; handle_new_user trigger)
  |-- Storage buckets: artwork, outputs, avatars, invoices, free-designs
  |-- Realtime (orders, invoices, subscriptions, chat)
External: Resend, Payoneer, WhatsApp/Meta, Anthropic, Cloudinary, S3
Scheduled jobs: /api/cron/* (sla-check, subscription-renewal, follow-ups, outbox)
```

Two Supabase clients (`lib/supabase/server.ts`):

- `createClient()`: the signed-in user's session; **RLS applies**.
- `createAdminClient()`: service role; **bypasses RLS**, server only.

---

## 4. Roles and access

| Role     | Portal      | Home      | Accent colour     |
| -------- | ----------- | --------- | ----------------- |
| admin    | `/admin`    | Dashboard | blue `#3B82F6`    |
| crm      | `/crm`      | Dashboard | indigo `#6366F1`  |
| client   | `/client`   | Dashboard | sky `#0EA5E9`     |
| designer | `/designer` | My Tasks  | emerald `#10B981` |

Middleware rules:

- A user opening another role's portal is redirected to their own portal.
- `/api/admin/*` is admin-only; `/api/crm/*` allows admin and crm.
- `/api/webhooks/*`, `/api/cron/*` and the inbound-email webhook skip session
  checks and verify their own signature or secret instead.
- Public pages skip auth entirely (fast path); `/` rewrites to `/home` for
  visitors without a session.

---

## 5. UI/UX design system

### 5.1 Principles

- Modern, fast and minimal, without a generic "AI template" look; the brand
  colours are kept, the layout is what improved.
- One source of truth for visual values: CSS variables (`app/globals.css`)
  mirrored in `lib/design-tokens.ts` and the Tailwind theme. No hard-coded hex
  in components.
- Light theme. Warm off-white background, white cards, near-black text.
- Content first in portals: no duplicate page titles (the Topbar carries the
  title and a one-line subtitle).

### 5.2 Colour

| Token                         | Value                             | Use                                   |
| ----------------------------- | --------------------------------- | ------------------------------------- |
| `--bg`                        | `#FAFAF9`                         | page background                       |
| `--surface`                   | `#FFFFFF`                         | cards                                 |
| `--elevated` / `--elevated2`  | `#F4F4F5` / `#E4E4E7`             | raised areas, tracks                  |
| `--txt` / `--txt2` / `--txt3` | `#050816` / `#374151` / `#6B7280` | text levels                           |
| `--border` / `2` / `3`        | near-black at 8 / 14 / 22 %       | dividers, outlines                    |
| `--blue`                      | `#2563EB`                         | primary brand, links, primary buttons |
| `--orange`                    | `#F97316`                         | secondary brand, highlights, urgency  |
| `--success`                   | `#16A34A`                         | paid, delivered, positive             |
| `--red`                       | `#DC2626`                         | errors, destructive                   |
| gradient-brand                | `135deg, #2563EB → #F97316`       | brand accents                         |

Each colour has `-light` (tinted background) and `-text` (accessible text)
variants for chips and badges.

### 5.3 Typography

- **Syne** (`font-syne`): headings, numbers on stat tiles, brand moments.
- **Inter** (`font-inter`): body, UI, tables.
- Self-hosted so builds never depend on Google Fonts.

### 5.4 Layout and motion

- Public site: full-bleed hero, then alternating sections with
  `SectionHeading`; content max width around 1200 px.
- Scroll reveal: `.reveal` elements with `data-dir` (up/down/left/right),
  enabled only when JS runs (`html.js`), so content is never hidden without JS.
- Hero media: poster image paints first; video/GIF loads after idle (fast LCP).
- Mobile: sticky `MobileCtaBar`, scroll-morph hero, compact cards instead of
  tables, `MobileBottomNav` in portals (5 slots, centre action highlighted).

### 5.5 Components

| Folder         | Components                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`           | Avatar, Badge, Button, Glyph, Input, Layout, Skeleton                                                                                                                     |
| `marketing`    | Nav, TopBar, Footer, OfferBanner, FreeSampleBanner, MobileCtaBar, MobileHeroScroll, ServicePageTemplate, TieredPricingTable, CouponInput, SewOutGuarantee, WhatsAppWidget |
| `shared`       | AnimatedSection, SectionHeading, TrustStatsSection, GradientOrb, BackToTop, ExitIntent, StructuredData                                                                    |
| `portfolio`    | PortfolioCard, PortfolioFilters, PortfolioModal, PortfolioPreview                                                                                                         |
| `blog`         | BlogContent, BlogComments                                                                                                                                                 |
| `portals`      | PortalLayout, Sidebar, Topbar, MobileBottomNav, NotificationsPage, PortalError, PortalClientWrapper                                                                       |
| `chat`         | ChatProvider, ChatSystem, ChatSidebar, ChatWindow, MessageBubble, MessageInput, NewChatSearch, OrderSelector                                                              |
| `social-proof` | LiveOrderProvider, LiveOrderToast                                                                                                                                         |
| root           | RealtimeRefresher, file-preview                                                                                                                                           |

### 5.6 Portal UX patterns

- **Shell:** left Sidebar (grouped nav, badge counts) + Topbar (title,
  subtitle, notifications, profile) + mobile bottom nav.
- **Stat tiles:** label 11 px uppercase, Syne number, optional hint line.
- **Status chips:** colour by meaning (blue in progress, orange needs action,
  green done, red failed). Invoice `pending` is shown as **"Unpaid"**.
- **Progress:** 4-step order bar "Received → Designing → Quality check →
  Delivered"; revisions show "Revising" on step 2 (`lib/order-progress.ts`).
- **Live data:** pages subscribe to Supabase Realtime and refresh on change
  (`RealtimeRefresher`).
- **Times:** relative times render after mount (no hydration mismatch) and
  refresh every 60 s.
- **Empty states:** every list has one, with the next action as a button.

### 5.7 Accessibility and performance

- Semantic sections with `aria-label`s on landmark regions; FAQ search
  labelled.
- Structured data: FAQ, Breadcrumb, Article, VideoObject.
- Public pages are static/ISR; portal pages are server-rendered per request.
- Measured on preview (Amplify): 100 page loads, median 440 ms, about
  14 requests/s.

---

## 6. Public website

### 6.1 Pages

| Path                                                         | Purpose                                                                                                                                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/home` (served at `/`)                                      | Landing page                                                                                                                                                                               |
| `/services` + 14 service pages                               | Service hub and SEO pages (3D puff, applique, bags, beanies, caps, corporate apparel, custom patches, embroidery, jacket back, left chest, logo, sportswear, towels, uniforms, vector art) |
| `/pricing`                                                   | Tiered price table, plans                                                                                                                                                                  |
| `/portfolio`                                                 | Filterable gallery with modal                                                                                                                                                              |
| `/blog`, `/blog/[slug]`                                      | Articles (ISR, 60 s), comments (moderated)                                                                                                                                                 |
| `/upload`                                                    | Guest order: upload artwork without an account                                                                                                                                             |
| `/subscribe`                                                 | Plan sign-up entry                                                                                                                                                                         |
| `/contact`                                                   | Contact form                                                                                                                                                                               |
| `/about`                                                     | Company page                                                                                                                                                                               |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth                                                                                                                                                                                       |
| `/privacy-policy`, `/refund-policy`, `/terms-and-conditions` | Legal                                                                                                                                                                                      |

### 6.2 Landing page sections (in order)

1. **Hero:** headline, facts row, poster then video, six service tiles across
   the foot of the hero (scroll-morph on mobile).
2. **Live statistics:** real counts from the database.
3. **Portfolio preview.**
4. **Visual proof:** before/after slider with tabs.
5. **Why choose us.**
6. **Sew-out guarantee.**
7. **How it works:** numbered steps with connectors (arrows on desktop).
8. **Pricing:** cards on mobile, table on desktop.
9. **Reviews / testimonials.**
10. **FAQ:** searchable.
11. **Final call to action.**

Site-wide: offer banner, WhatsApp widget, exit-intent prompt, live order
toasts, back-to-top.

### 6.3 Public flows

- **Guest order (`/upload` → `/api/upload/guest-order`):** up to 5 files,
  25 MB each, coupon optional. Creates a CRM lead with a reference number,
  emails an acknowledgement, alerts staff (and WhatsApp). Limited to 5 per
  hour per address.
- **Contact (`/api/contact`):** rate-limited; creates a lead.
- **Newsletter (`/api/subscribe`):** validated email, 5 per 15 min.
- **Coupon check (`/api/coupons/validate`):** 20 tries per 15 min.
- **Blog comments:** 3 per 15 min, held for approval, emails never exposed.

---

## 7. Client portal

Navigation: Dashboard · New Order · My Orders · Invoices · My Reviews ·
Messages · Notifications · Plans & Billing.

| Page                                      | What it does                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Dashboard** `/client`                   | Welcome card (avatar upload, first name, summary, New order / My orders). Plan strip: "X of Y credits left" bar, renewal date, pending or cancellation states. Action row: unpaid invoices (Pay now) and orders awaiting a review. Tiles: In progress, Delivered, Total orders, Total paid. "Your orders" list with the 4-step progress bar and ETA. Prices and credits per design by category. Live via Realtime. |
| **New Order** `/client/new-order`         | Step wizard: service, size, colours, placement, formats, stitch count, instructions, artwork upload, coupon, pay by credits or invoice. Server prices it (`/api/orders/create`); retries are idempotent.                                                                                                                                                                                                           |
| **My Orders** `/client/my-orders`         | Every order with status timeline, pay link for unpaid, download once paid, request revision, leave review.                                                                                                                                                                                                                                                                                                         |
| **Order detail** `/client/my-orders/[id]` | Full spec, files, timeline, deadline chip ("Nh left", "finishing up"), edit spec while editable, revision request, review.                                                                                                                                                                                                                                                                                         |
| **Invoices** `/client/invoices`           | Unpaid first, status "Unpaid/Paid/Failed/Refunded", Pay link, PDF, live updates.                                                                                                                                                                                                                                                                                                                                   |
| **My Reviews**                            | Reviews given, average rating.                                                                                                                                                                                                                                                                                                                                                                                     |
| **Messages**                              | Chat with staff, attachments, per-order threads.                                                                                                                                                                                                                                                                                                                                                                   |
| **Plans & Billing** `/client/subscribe`   | Choose or change plan, cancellation with reason, history, buy credit packs.                                                                                                                                                                                                                                                                                                                                        |
| **Notifications**                         | In-app list; web push optional.                                                                                                                                                                                                                                                                                                                                                                                    |

---

## 8. Designer portal

Navigation: My Tasks · Completed · Messages · Notifications · Settings.

| Page          | What it does                                                                        |
| ------------- | ----------------------------------------------------------------------------------- |
| **My Tasks**  | Assigned orders, artwork downloads, mark In Progress, move to Review.               |
| **Upload**    | Upload output files (versions for revisions); counts "in progress · need revision". |
| **Completed** | Delivered work and reviews received.                                                |
| **Settings**  | Name and specialties.                                                               |

Designers can change only an order's status (enforced in the database by
migration 069 once applied).

---

## 9. CRM portal

Navigation: Dashboard · Pipeline · Contacts · Messages · Reviews ·
Notifications · Settings.

| Page                      | What it does                                                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard** `/crm`      | Pipeline totals, follow-ups due, recent activity, attention panel.                                                                                        |
| **Pipeline** `/crm/leads` | Lead stages (lead → contacted → quote sent → negotiation → won/lost), lead timeline (`lead_events`), follow-ups, convert lead to order, AI draft replies. |
| **Contacts**              | Customers with tier, activity, activate/deactivate.                                                                                                       |
| **Messages**              | Real-time chat with customers (the separate "Inbox" was removed).                                                                                         |
| **Reviews**               | Read reviews; publish/hide only for admins.                                                                                                               |
| **Settings**              | Profile name.                                                                                                                                             |

---

## 10. Admin portal

Navigation: Dashboard · Reports · Orders · Clients · Designers · Invoices ·
Subscriptions · Coupons · Blog · Portfolio · Pricing · Support Inbox (Messages,
Send Email) · Reviews · Leads · Notifications · Settings.

| Page                           | What it does                                                             |
| ------------------------------ | ------------------------------------------------------------------------ |
| **Dashboard**                  | KPIs, attention items (unpaid, late, unassigned).                        |
| **Reports**                    | Revenue, orders, designer performance (live revision rate).              |
| **Orders / order detail**      | Assign designer, change status, pending-payment counts, files, edit log. |
| **Clients**                    | Tier, active toggle, last sign-in (from Supabase Auth), credits.         |
| **Designers**                  | Create designer accounts, stats, live revision rate, payouts.            |
| **Invoices**                   | Mark paid, payment links, PDFs, extra-credit invoices.                   |
| **Subscriptions**              | Approve, pause, resume, cancel, universal payment link.                  |
| **Coupons**                    | Create, disable (DISABLED badge), redemption counts.                     |
| **Blog / Portfolio**           | Content management, ordering, categories.                                |
| **Pricing**                    | Service tiers and prices.                                                |
| **Messages / Send Email**      | Chat; compose email, synced inbox (Resend).                              |
| **Reviews / Leads / Settings** | Moderation, pipeline view, platform settings.                            |

---

## 11. Order lifecycle

Statuses (`order_status` enum): `submitted → assigned → in_progress →
review → delivered`, plus `revision`, `cancelled`, `refunded`.

```
submitted --assign--> assigned --designer starts--> in_progress
   in_progress --designer uploads--> review --admin QA--> delivered
   delivered --client asks--> revision --> in_progress ... --> delivered
```

- **Invoice creation:** automatically when an order reaches `review` (or at
  `delivered` if missing). A $0 order (paid with plan credits) gets an invoice
  already marked paid.
- **Payment gating:** finished files download only when the order has a
  **paid** invoice (database rule `006_payment_gating_rls`). The app checks
  the same (`isOrderPaid`).
- **Revisions:** recorded in `audit_logs` (`revision_requested`, or a status
  change to `revision`); used for designer revision rates.
- **Deadlines:** server-computed SLA (`lib/sla.ts`); `/api/cron/sla-check`
  flags late orders.

---

## 12. Billing: invoices, plans, credits, coupons

### 12.1 Invoices

- Status: `pending` (shown "Unpaid"), `paid`, `failed`, `refunded`.
- Several invoices per order are allowed (migration 015); code always picks
  the right one (pending first).
- **Payoneer webhook** (`/api/webhooks/payoneer`): signed; marks the pending
  invoice paid, uses the invoice amount for emails, LTV and PDF; refunds
  handled; redeliveries are no-ops.
- PDF generated on payment (`lib/pdf/invoice.ts`), stored in bucket
  `invoices`.

### 12.2 Plans (`lib/plans.ts`)

| Plan     | Designs / month | Price | Per design |
| -------- | --------------- | ----- | ---------- |
| Starter  | 10              | $59   | $5.90      |
| Business | 30              | $169  | $5.63      |
| Pro      | 50              | $289  | $5.78      |
| Pro Max  | 80              | $489  | $6.11      |

Note: Pro and Pro Max cost more per design than Business (open question).
Big designs cost more credits per plan. Unused designs can roll over.
Renewal runs on `/api/cron/subscription-renewal`. Cancellation has a review
step and a cooldown.

### 12.3 Extra credits

One-time packs (`lib/credit-packs.ts`): **5 for $25, 10 for $45, 25 for
$99**. Priced by the server only; credits are granted when the invoice is paid
and only for a real pack paid in full.

### 12.4 Paying with credits

Plan credits are used first, then extra credits. Credits are reserved
atomically **before** the order is created and released if creation fails
(`lib/credit-reservation.ts`, `consume_sub_credits` from migration 067).

### 12.5 Coupons

Validated server-side (code, visitor, file count, order total); redemption
recorded per order; admin can disable.

---

## 13. Messaging, notifications, email, WhatsApp, AI

- **Chat:** `messages` table + Realtime; per-order threads; attachments via
  `/api/chat/upload`; recipients notified by `/api/message-notify` (the caller
  can only notify about a message they sent).
- **Notifications:** `notifications` table, bell + page per portal, web push
  (`user_push_subscriptions`, VAPID), delivery through an outbox
  (`notification_outbox`, `/api/cron/outbox`) with failure log.
- **Email (Resend):** transactional mail (order submitted, delivered, payment
  required/confirmed, review request, welcome, subscription). Sent mail logged
  (`sent_emails`); inbound mail via webhook or "Sync from Resend"
  (`received_emails`); bounces/complaints/events tracked.
- **WhatsApp / Meta:** inbound webhooks (signature-checked) feed
  conversations; owner pinged on new orders and requests.
- **AI:** CRM AI drafts (`/api/crm/ai-draft`, `ai_drafts`), sales agent policy
  and prompts (`lib/ai/*`).
- **Follow-ups:** lead follow-up schedule (`lead_follow_ups`,
  `/api/cron/follow-ups`).

---

## 14. API reference

71 route handlers. Auth: S = signed in, A = admin, C = admin or crm, W =
webhook signature, K = cron secret, P = public (rate-limited where noted).

| Group         | Routes                                                                                                                                                                                                                                                                                                |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Orders        | `orders/create` S · `orders/[id]/status` C · `orders/[id]/edit` S(owner) · `orders/[id]/edit-log` S · `orders/[id]/artwork-failed` S · `orders/revision` S · `orders/tiers` P                                                                                                                         |
| Uploads       | `upload/artwork` S · `upload/output` S(designer/admin) · `upload/output/delete` S · `upload/guest-order` P(5/h) · `chat/upload` S · `client/avatar` S                                                                                                                                                 |
| Invoices      | `invoices/[id]/checkout` S · `invoices/[id]/pdf` S · `invoices/[id]/status` A                                                                                                                                                                                                                         |
| Subscriptions | `subscriptions/checkout` S · `subscriptions/cancel` S · `subscriptions/cancel-review` A · `subscriptions/extra-credits` S                                                                                                                                                                             |
| Messaging     | `message-notify` S · `review-notify` S(owner) · `notifications` S · `push-subscribe` S                                                                                                                                                                                                                |
| Public        | `contact` P · `subscribe` P · `coupons/validate` P · `portfolio` P · `blog/[slug]/comments` P · `health` P                                                                                                                                                                                            |
| CRM           | `crm/ai-draft` · `crm/contact-lead` · `crm/convert-to-order` · `crm/lead-orders` (all C)                                                                                                                                                                                                              |
| Admin         | `admin/*` (A): audit, blog (+comments, seed), categories, create-designer, credits, email (attachment, bodies, read, sync, upload), files, health, logo, orders/assign-revision, portfolio (+reorder), send-email, setup-portfolio, subscriptions (create, email), upload · `designers/[id]/payout` A |
| Auth          | `auth/auto-confirm` S · `auth/send-welcome` S · `auth/callback`                                                                                                                                                                                                                                       |
| Webhooks      | `webhooks/payoneer` W · `webhooks/resend` W · `admin/email-inbound` W · `webhooks/whatsapp` W · `webhooks/meta` W                                                                                                                                                                                     |
| Cron          | `cron/sla-check` (_/30 min) · `cron/subscription-renewal` (daily 04:05) · `cron/follow-ups` (hourly :20) · `cron/outbox` (_/5 min), all K                                                                                                                                                             |

---

## 15. Data model

**41 tables**, 69 migrations (`supabase/migrations/001…069`).

| Area      | Tables                                                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| People    | `users`, `clients`, `designers`                                                                                                                |
| Orders    | `orders`, `order_files`, `order_edit_log`, `service_tiers`, `reviews`                                                                          |
| Billing   | `invoices`, `client_subscriptions`, `coupons`, `coupon_redemptions`, `platform_settings`                                                       |
| CRM       | `crm_leads`, `lead_events`, `lead_follow_ups`, `ai_drafts`, `contact_channels`, `conversations`, `conversation_messages`, `conversation_notes` |
| Messaging | `messages`, `notifications`, `notification_outbox`, `notification_failures`, `user_push_subscriptions`                                         |
| Email     | `sent_emails`, `received_emails`, `email_events`, `email_bounces`, `email_complaints`, `email_failures`, `subscribers`                         |
| Content   | `blog_posts`, `blog_comments`, `portfolios`, `portfolio_images`, `categories`, `free_designs`, `free_design_images`                            |
| Ops       | `audit_logs`                                                                                                                                   |

Storage buckets: `artwork`, `outputs`, `avatars`, `invoices`, `free-designs`.

Database triggers/functions: `handle_new_user` (creates profile on sign-up),
`sync_order_stats` (LTV, designer counts, timestamps), `my_role` /
`my_client_id` / `my_designer_id` (RLS helpers), credit and subscription RPCs.

---

## 16. Security model

**In place and verified (preview + production checks, 31/31):**

- Every admin/CRM/order/invoice/notification API refuses anonymous calls (401).
- Cron jobs require `CRON_SECRET` (fail closed when unset).
- Payoneer, Resend, WhatsApp and Meta webhooks verify signatures; Resend fails
  closed in production when its secret is unset.
- Payment gating on downloads in the database.
- Server-side pricing for orders and credit packs; idempotent order creation.
- Rate limits on public forms (per-instance memory, bounded).
- No service-role key in the browser; blog commenter emails never returned.

**Written, NOT yet applied to the live database (critical):**

| Migration                              | Closes                                                                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `067_lock_down_credit_rpcs`            | Any signed-in user could add credits (negative `decrement_credit_balance`), reset plan usage, burn others' credits, or approve their own subscription.           |
| `068_close_privilege_escalation`       | Sign-up with `role: "admin"` created an admin; users could set their own role, credits, tier, LTV; customers could insert active subscriptions or paid invoices. |
| `069_limit_designer_and_review_writes` | Designers could change order price or their own stats; reviews on other people's or undelivered orders.                                                          |

The code already works with or without these migrations. Until they are
applied, the holes are open on the live database.

---

## 17. Deployment and infrastructure

| Item             | Value                                                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Host             | AWS Amplify Gen 3, app `genxdigitizing`, account 269149006088, region ap-southeast-2, CLI profile `genx`                                 |
| Git              | `github.com/zyn786/GenXDigitizing`; `main` → production, other branches → preview                                                        |
| Production       | https://genxdigitizing.amplify.app (deployment `qf4x04zdii`, commit `fa9f391`)                                                           |
| Preview          | https://preview-lnbx--genxdigitizing.amplify.app (`remediation/production-readiness`)                                                    |
| Supabase project | `dtrkqzlwihwfzeptytvi`                                                                                                                   |
| Domain           | www.genxdigitizing.com still points at the old Vercel deployment (not moved)                                                             |
| Scheduled jobs   | `infra/cron-schedules.yaml` (EventBridge Scheduler → Lambda → `/api/cron/*`), not deployed yet; `vercel.json` crons are the old schedule |

**Environment variables** (set per environment with `aws amplifygen3 var set`;
secrets with `--secret`): Supabase URL/anon/service keys, Resend, Anthropic,
VAPID, WhatsApp/Meta, `FOLLOW_UPS_ENABLED`, `NEXT_PUBLIC_APP_URL`,
`CRON_SECRET` (preview only). Missing in both: Payoneer, Cloudinary, `S3_*`,
`COMPANY_*`, `RESEND_WEBHOOK_SECRET`.

---

## 18. Testing and QA

- **Unit/integration:** Vitest, 41 files, **548 passing**: pricing, credits
  (including a 50-concurrent-order race), invoices, Payoneer webhook, rate
  limiter (50,000-key flood), navigation, email text, order progress, outbox,
  channels.
- **Static checks:** `tsc --noEmit` and ESLint clean.
- **Live stress test** (`stress.mjs`, read-only): 100 page loads under
  concurrency, 31 refusal/bad-input checks, rate-limit trip. Preview: all pass.
- **Not yet run:** migrations 067–069 against a throwaway Postgres (harness
  ready; needs the `postgres:16-alpine` image).

---

## 19. Project phases (history)

| Phase                        | Work                                                                                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Audit                     | Weakness review of code, security and infrastructure.                                                                                     |
| 2. Platform upgrade          | Next 14 → 15.5 (async request APIs), zod 4, resend 6, vitest 5; self-hosted fonts; dependency vulnerabilities reduced.                    |
| 3. Hosting move              | Vercel → AWS Amplify Gen 3 (`amplify.jsonc`, `docs/DEPLOY-AMPLIFY.md`), env vars and secrets, cron design.                                |
| 4. Redesign                  | Whole-site UI refresh (same colours, better layout), removed framer-motion and dead code, hero/stats/glyph/service tiles/portfolio cards. |
| 5. Admin sweep               | Client names, turnaround, email bodies, stat tiles, coupons, portfolio/blog, last sign-in, designer revision rate.                        |
| 6. CRM                       | New dashboard, Inbox removed, real-time Messages, Contacts fixes, Reviews role gating, notification links.                                |
| 7. Client portal             | New dashboard, My Orders, order detail, invoices, subscription fixes.                                                                     |
| 8. Billing correctness       | Multiple invoices per order, Payoneer multi-invoice, $0 credit orders unlocked, payment gating helper.                                    |
| 9. Stress test and hardening | Rate limits, input limits, review-notify, Next 15 cookies, credit race, credit-pack pricing, sign-up role, migrations 067–069.            |
| 10. Release                  | Commit `55d0c43` → preview (pass) → production; `fa9f391` redeploy.                                                                       |

---

## 20. Current status and open items

**Production:** deployed; public pages work. Server features (orders, tiers,
dashboards, payments, blog posts) fail with `Invalid API key` because the
production `SUPABASE_SERVICE_ROLE_KEY` is still not accepted. Fix: set the
correct key, then rebuild.

**Needs a decision or action:**

1. Production Supabase service key (owner sets it; then rebuild).
2. Test then apply migrations 067–069 to the live database.
3. Blog page fix (unused `?preview` read) — done locally, not committed.
4. Production `CRON_SECRET`, `RESEND_WEBHOOK_SECRET`, Payoneer and other
   missing variables.
5. Deploy scheduled jobs (`infra/cron-schedules.yaml`).
6. Move the domain to Amplify; then set `NEXT_PUBLIC_APP_URL` to it.
7. Doubled lifetime value (trigger plus code both add LTV; affected clients
   need recalculating).
8. Plan pricing intent (Pro/Pro Max per-design cost).
9. Whether CRM staff may publish/hide reviews.
10. Invoice PDFs are public URLs; decide if the bucket should be private.
11. WhatsApp/Meta webhooks on or off.
12. Test customer and designer accounts.
13. Remove `@vercel/analytics`; shared rate limiter across instances.
14. Rotate the previously exposed secrets.
15. Delete one test row in `email_events`.
16. Four local edits (about, pricing, services pages, admin PricingUI) are
    uncommitted on purpose.

---

## 21. Runbook

```bash
# Local
npm run dev                      # http://localhost:3000
npx tsc --noEmit                 # type-check
npx next lint --quiet            # lint
npx vitest --run                 # tests

# Amplify (profile genx, region ap-southeast-2)
aws amplifygen3 env list --app genxdigitizing --region ap-southeast-2
aws amplifygen3 var list --app genxdigitizing --env production --region ap-southeast-2
aws amplifygen3 deployment list --app genxdigitizing --env production --region ap-southeast-2
aws amplifygen3 logs get --since 30m -e production -a genxdigitizing --region ap-southeast-2

# Set a secret without it appearing on screen (Git Bash)
read -rs -p "Value: " K; echo; echo "length: ${#K}"; printf %s "$K" | \
  aws amplifygen3 var set NAME --secret --app genxdigitizing -e production --region ap-southeast-2; unset K

# Deploy: push to main (production) or any other branch (preview).
# Variable changes apply on the next deployment.
```

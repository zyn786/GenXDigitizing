-- ============================================================
-- Migration 070: WhatsApp order updates, by customer consent
-- ============================================================
-- Customers turn updates on or off on the portal's Notifications page
-- (/api/client/whatsapp). whatsapp_opt_in_at is the consent record: nothing is
-- sent while it is null. The app works without this migration; the switch just
-- reports that updates are not available yet.
--
-- Additive and idempotent.

alter table public.clients
  add column if not exists whatsapp_number text,
  add column if not exists whatsapp_opt_in_at timestamptz;

comment on column public.clients.whatsapp_number is
  'E.164 digits, no plus. Entered by the customer for order updates.';
comment on column public.clients.whatsapp_opt_in_at is
  'When the customer agreed to WhatsApp order updates. Null means do not send.';

notify pgrst, 'reload schema';

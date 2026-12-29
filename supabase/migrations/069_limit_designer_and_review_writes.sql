-- ============================================================
-- Migration 069: column limits for designers, honest reviews
-- ============================================================
-- Same class of problem as 068, found in the same sweep of every write
-- policy in this repo:
--
--  1. orders_designer_upd (001) lets a designer update ANY column of an order
--     assigned to them; its WITH CHECK only constrains `status`. A designer
--     could set price = 0, move the order to review, and the invoice is then
--     created at $0 (already settled since the credit-order fix), so the
--     customer downloads for free. Or rewrite client_id / deadline / notes.
--     The designer portal only ever sends { status, in_progress_at }
--     (app/(portals)/designer/tasks/DesignerTasksClient.tsx).
--  2. designers_update / designers_insert (001) let a designer rewrite their
--     own avg_rating, revision_rate, completed_orders, and let ANY account
--     (a client too) create a designers row. The portal only sends
--     { specialties } (designer/settings/DesignerSettingsUI.tsx).
--  3. reviews_client_ins (001) checks client_id only, not the order: a
--     customer could post a review on someone else's order (and, as order_id
--     is UNIQUE, stop the real customer from ever reviewing it) or on an
--     order not yet delivered.
--
-- Guards bind only browser/session requests (is_end_user_request(), from
-- 068); the service role and SECURITY DEFINER triggers such as
-- sync_order_stats are unaffected. The orders guard is named to sort before
-- the other BEFORE UPDATE triggers on orders, so it compares what the caller
-- sent, before sync_order_stats stamps its timestamps.
--
-- Requires 068 (is_end_user_request). Idempotent.

-- ------------------------------------------------------------
-- 1. orders: a designer may change only status and in_progress_at
-- ------------------------------------------------------------
create or replace function public.guard_orders_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_allowed text[] := array['status', 'in_progress_at', 'updated_at'];
begin
  if not public.is_end_user_request() then
    return new;
  end if;
  if coalesce(public.my_role()::text, '') <> 'designer' then
    return new;  -- admins: full control; other roles have no update policy
  end if;
  if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
    raise exception 'Designers can change only the order status' using errcode = '42501';
  end if;
  return new;
end; $$;

drop trigger if exists trg_a_guard_orders_columns on public.orders;
create trigger trg_a_guard_orders_columns
  before update on public.orders
  for each row execute function public.guard_orders_columns();

-- ------------------------------------------------------------
-- 2. designers: own specialties only; rows created by admins
-- ------------------------------------------------------------
create or replace function public.guard_designers_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_allowed text[] := array['specialties', 'updated_at'];
begin
  if not public.is_end_user_request() then
    return new;
  end if;
  if coalesce(public.my_role()::text, '') = 'admin' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    raise exception 'Designer profiles are created by an admin' using errcode = '42501';
  end if;
  if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
    raise exception 'Designers can edit only their specialties here' using errcode = '42501';
  end if;
  return new;
end; $$;

drop trigger if exists trg_a_guard_designers_columns on public.designers;
create trigger trg_a_guard_designers_columns
  before insert or update on public.designers
  for each row execute function public.guard_designers_columns();

-- ------------------------------------------------------------
-- 3. reviews: only on your own delivered order
-- ------------------------------------------------------------
drop policy if exists "reviews_client_ins" on public.reviews;
create policy "reviews_client_ins" on public.reviews
  for insert to authenticated
  with check (
    public.my_role() = 'client'
    and client_id = public.my_client_id()
    and exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.client_id = public.my_client_id()
        and o.status = 'delivered'
    )
  );

notify pgrst, 'reload schema';

-- ============================================================
-- VERIFY
-- ============================================================
select event_object_table as table_name, trigger_name, action_timing, event_manipulation
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('orders', 'designers')
order by event_object_table, trigger_name;

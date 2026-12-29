-- ============================================================
-- Migration 068: close privilege escalation and self-service money writes
-- ============================================================
-- Found by reading the policies in this repo (001, 015, 028). The live
-- database may have drifted, so run the AUDIT block at the bottom first and
-- compare. Each hole is usable from the browser console with the public anon
-- key and an ordinary account, which anyone can register:
--
--  1. handle_new_user() took the role from raw_user_meta_data, which the
--     person signing up controls:  signUp({ options: { data: { role: 'admin' } } })
--     created an ADMIN.
--  2. users_update  (id = auth.uid())  has no column limit: any user could
--     `update users set role = 'admin' where id = <self>`.
--  3. clients_update (user_id = auth.uid()) has no column limit: a customer
--     could set their own credit_balance, tier and ltv.
--  4. sub_client_insert / sub_client_update let a customer insert or edit
--     their own subscription: status 'active', designs_total 9999.
--  5. invoices_client_ins let a customer insert their own invoice with
--     status 'paid' against their order, and output downloads unlock on any
--     paid invoice for the order (006_payment_gating_rls.sql).
--
-- What the app still needs, and keeps:
--   * every write to clients, client_subscriptions and invoices for customers
--     goes through server routes using the service role (checked 2026-12-30);
--   * users may still edit their own name, phone and avatar;
--   * admins keep full control from the browser; CRM keeps changing tier and
--     activating/deactivating accounts.
--
-- Column guards are BEFORE triggers rather than policies because RLS cannot
-- compare OLD and NEW. They only bind requests made as `authenticated`/`anon`
-- (the browser and session clients); the service role, the SQL editor and
-- SECURITY DEFINER functions are unaffected.
--
-- Idempotent. Safe to run more than once.

-- ------------------------------------------------------------
-- 1. Sign-up: role from app_metadata only (service-key settable)
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_role public.user_role;
begin
  begin
    -- raw_app_meta_data can only be written with the service key (admin API,
    -- e.g. app/api/admin/create-designer). raw_user_meta_data is whatever the
    -- person signing up sent, so it never decides the role.
    v_role := coalesce(
      (new.raw_app_meta_data->>'role')::public.user_role,
      'client'
    );
  exception when others then
    v_role := 'client';
  end;

  insert into public.users (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    v_role
  )
  on conflict (id) do nothing;

  if v_role = 'client' then
    insert into public.clients (user_id, company_name, country)
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'company_name', ''),
      coalesce(new.raw_user_meta_data->>'country', '')
    )
    on conflict (user_id) do nothing;
  end if;

  if v_role = 'designer' then
    insert into public.designers (user_id)
    values (new.id)
    on conflict (user_id) do nothing;
  end if;

  return new;
end; $$;

-- ------------------------------------------------------------
-- 2. Shared helper: is this a browser/session request by a non-admin?
-- ------------------------------------------------------------
create or replace function public.is_end_user_request()
returns boolean language sql stable set search_path = '' as $$
  select current_user in ('authenticated', 'anon')
$$;

-- ------------------------------------------------------------
-- 3. users: role, is_active and email are not self-service
-- ------------------------------------------------------------
create or replace function public.guard_users_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_caller text;
begin
  if not public.is_end_user_request() then
    return new;
  end if;
  v_caller := coalesce(public.my_role()::text, '');

  if tg_op = 'INSERT' then
    if v_caller <> 'admin' then
      new.role := 'client';
      new.is_active := true;
    end if;
    return new;
  end if;

  if new.role is distinct from old.role and v_caller <> 'admin' then
    raise exception 'Only an admin can change a role' using errcode = '42501';
  end if;
  if new.is_active is distinct from old.is_active and v_caller not in ('admin', 'crm') then
    raise exception 'Only staff can activate or deactivate an account' using errcode = '42501';
  end if;
  if new.email is distinct from old.email and v_caller <> 'admin' then
    raise exception 'Email is changed through account settings, not here' using errcode = '42501';
  end if;
  return new;
end; $$;

drop trigger if exists trg_guard_users_columns on public.users;
create trigger trg_guard_users_columns
  before insert or update on public.users
  for each row execute function public.guard_users_columns();

-- ------------------------------------------------------------
-- 4. clients: money and tier are staff-only
-- ------------------------------------------------------------
create or replace function public.guard_clients_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_caller text;
begin
  if not public.is_end_user_request() then
    return new;
  end if;
  v_caller := coalesce(public.my_role()::text, '');

  if tg_op = 'INSERT' then
    if v_caller <> 'admin' then
      new.credit_balance := 0;
      new.ltv := 0;
      new.tier := 'new';
    end if;
    return new;
  end if;

  if v_caller = 'admin' then
    return new;
  end if;
  if new.credit_balance is distinct from old.credit_balance
     or new.ltv is distinct from old.ltv
     or new.user_id is distinct from old.user_id then
    raise exception 'Credits, lifetime value and owner are admin-only' using errcode = '42501';
  end if;
  if new.tier is distinct from old.tier and v_caller <> 'crm' then
    raise exception 'Only staff can change a client tier' using errcode = '42501';
  end if;
  return new;
end; $$;

drop trigger if exists trg_guard_clients_columns on public.clients;
create trigger trg_guard_clients_columns
  before insert or update on public.clients
  for each row execute function public.guard_clients_columns();

-- ------------------------------------------------------------
-- 5. Subscriptions and invoices: no customer writes at all
-- ------------------------------------------------------------
-- Customers create, cancel and pay through /api/subscriptions/* and
-- /api/invoices/*, which use the service role. Reads are unchanged.
drop policy if exists sub_client_insert on public.client_subscriptions;
drop policy if exists sub_client_update on public.client_subscriptions;
drop policy if exists "invoices_client_ins" on public.invoices;

notify pgrst, 'reload schema';

-- ============================================================
-- AUDIT: run before and after. Expected after:
--   * no INSERT/UPDATE/ALL policy on client_subscriptions or invoices whose
--     condition lets a client in (only admin ones);
--   * both guard triggers listed.
-- ============================================================
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('users', 'clients', 'client_subscriptions', 'invoices')
  and cmd in ('INSERT', 'UPDATE', 'ALL')
order by tablename, policyname;

select event_object_table as table_name, trigger_name
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name in ('trg_guard_users_columns', 'trg_guard_clients_columns');

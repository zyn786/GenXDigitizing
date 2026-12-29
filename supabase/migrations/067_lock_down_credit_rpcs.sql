-- ============================================================
-- Migration 067: lock down the credit and subscription RPCs
-- ============================================================
-- Every function below is SECURITY DEFINER (it bypasses RLS) and, per 042,
-- EXECUTE is granted to `authenticated` -- i.e. to any account, and anyone can
-- register. None of them checked who was calling or what amount was passed:
--
--   decrement_credit_balance(client, amount)
--       `credit_balance - p_amount where credit_balance >= p_amount` with a
--       NEGATIVE amount ADDS credits. Any signed-in user could mint unlimited
--       credits for themselves (or anyone) from the browser console.
--   decrement_sub_usage(sub, [amount])
--       Resets a subscription's usage: unlimited designs on any plan.
--   increment_sub_usage(sub, [amount])
--       Burns another customer's plan credits.
--   approve_subscription(sub, client, link)
--       Activates a subscription, marks its invoice PAID and upgrades the
--       client tier. A customer could approve their own pending plan without
--       paying.
--
-- 042 kept the `authenticated` grants because the browser called these. That
-- is no longer true: credit consumption moved to app/api/orders/create (service
-- role), and approve_subscription's only caller is the admin subscriptions
-- page. So:
--   * the three credit functions become service-role only, and
--     decrement_credit_balance refuses non-positive amounts;
--   * approve_subscription keeps its browser grant but refuses non-admins;
--   * consume_sub_credits() is added: an atomic "use N plan credits only if
--     that many are left", so two simultaneous orders can no longer both spend
--     the last credit (app/api/orders/create read-then-wrote).
--
-- Safe to run repeatedly. Every object is guarded with to_regprocedure().
-- Verify with the SELECT at the bottom.

-- ------------------------------------------------------------
-- 1. decrement_credit_balance: positive amounts only
-- ------------------------------------------------------------
do $do$
declare
  v_args text;
begin
  select pg_get_function_arguments(p.oid) into v_args
  from pg_proc p
  where p.oid = to_regprocedure('public.decrement_credit_balance(uuid, integer)');
  if v_args is null then
    raise notice 'SKIP: decrement_credit_balance not found';
    return;
  end if;
  execute format(
    'create or replace function public.decrement_credit_balance(%s) '
    'returns boolean language plpgsql security definer set search_path = %L as %L',
    v_args, '',
    $body$
begin
  if p_amount is null or p_amount <= 0 then
    return false;
  end if;
  update public.clients set credit_balance = credit_balance - p_amount
  where id = p_client_id and credit_balance >= p_amount;
  return found;
end;
$body$
  );
end $do$;

-- ------------------------------------------------------------
-- 2. consume_sub_credits: atomic, bounded plan-credit use
-- ------------------------------------------------------------
create or replace function public.consume_sub_credits(p_sub_id uuid, p_amount integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_amount is null or p_amount <= 0 then
    return false;
  end if;
  -- One statement: the row lock makes concurrent callers queue, and the
  -- second re-checks the condition against the first one's result.
  update public.client_subscriptions
  set designs_used = designs_used + p_amount,
      updated_at = now()
  where id = p_sub_id
    and status = 'active'
    and designs_total - designs_used + coalesce(designs_rolled_over, 0) >= p_amount;
  return found;
end;
$$;

-- ------------------------------------------------------------
-- 3. Service role only for the credit functions
-- ------------------------------------------------------------
do $$
declare
  fn  text;
  fns text[] := array[
    'public.decrement_credit_balance(uuid, integer)',
    'public.increment_sub_usage(uuid)',
    'public.increment_sub_usage(uuid, integer)',
    'public.decrement_sub_usage(uuid)',
    'public.decrement_sub_usage(uuid, integer)',
    'public.consume_sub_credits(uuid, integer)'
  ];
begin
  foreach fn in array fns loop
    if to_regprocedure(fn) is null then continue; end if;
    execute format('revoke execute on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 4. approve_subscription: admins (or the service role) only
-- ------------------------------------------------------------
-- Body is 044's, with the role check added first. The argument list is read
-- from the catalog for the reason 044 gives (the deployed function carries a
-- DEFAULT that a typed signature would fail to match).
do $do$
declare
  v_args text;
begin
  select pg_get_function_arguments(p.oid) into v_args
  from pg_proc p
  where p.oid = to_regprocedure('public.approve_subscription(uuid, uuid, text)');
  if v_args is null then
    raise notice 'SKIP: approve_subscription not found';
    return;
  end if;
  execute format(
    'create or replace function public.approve_subscription(%s) '
    'returns jsonb language plpgsql security definer set search_path = %L as %L',
    v_args, '',
    $body$
declare
  v_sub record;
  v_inv record;
  v_client_tier public.client_tier;
  v_new_tier    public.client_tier;
  v_tier_rank_new     int;
  v_tier_rank_current int;
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and coalesce(public.my_role()::text, '') <> 'admin' then
    return jsonb_build_object('success', false, 'error', 'Only an admin can approve a subscription');
  end if;

  select * into v_sub from public.client_subscriptions where id = p_sub_id;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Subscription not found');
  end if;
  if v_sub.client_id <> p_client_id then
    return jsonb_build_object('success', false, 'error', 'Subscription does not belong to that client');
  end if;

  update public.client_subscriptions
  set status = 'active', updated_at = now()
  where id = p_sub_id;

  select * into v_inv from public.invoices
  where client_id = p_client_id
    and status = 'pending'
    and notes ilike '%subscription%'
  order by created_at desc
  limit 1;

  if found then
    update public.invoices
    set status = 'paid',
        paid_at = now(),
        payoneer_checkout_url = coalesce(p_payment_link, payoneer_checkout_url)
    where id = v_inv.id;
  end if;

  select tier into v_client_tier from public.clients where id = p_client_id;

  case v_sub.plan
    when 'pro_max'  then v_new_tier := 'vip'::public.client_tier;
    when 'pro'      then v_new_tier := 'vip'::public.client_tier;
    when 'business' then v_new_tier := 'active'::public.client_tier;
    when 'starter'  then v_new_tier := 'new'::public.client_tier;
    else                 v_new_tier := 'new'::public.client_tier;
  end case;

  v_tier_rank_new := case v_new_tier::text
    when 'vip' then 2 when 'active' then 1 else 0 end;
  v_tier_rank_current := case v_client_tier::text
    when 'vip' then 2 when 'active' then 1 else 0 end;

  if v_tier_rank_new >= v_tier_rank_current then
    update public.clients set tier = v_new_tier where id = p_client_id;
  end if;

  return jsonb_build_object(
    'success', true,
    'plan', v_sub.plan,
    'designs_total', v_sub.designs_total
  );
end;
$body$
  );
end $do$;

notify pgrst, 'reload schema';

-- ============================================================
-- VERIFY: expected authd_can = false for every row except
-- approve_subscription; service_can = true for every row.
-- ============================================================
select
  p.oid::regprocedure                                   as function,
  has_function_privilege('anon',          p.oid, 'EXECUTE') as anon_can,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authd_can,
  has_function_privilege('service_role',  p.oid, 'EXECUTE') as service_can
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('approve_subscription', 'decrement_credit_balance',
                    'increment_sub_usage', 'decrement_sub_usage', 'consume_sub_credits')
order by 1;

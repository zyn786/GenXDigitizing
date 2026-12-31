-- ============================================================
-- Migration 071: make the column guards from 068 and 069 take effect
-- ============================================================
-- The four guard functions were created SECURITY DEFINER. Inside such a
-- function current_user is the function's OWNER, not the caller, so
-- is_end_user_request() returned false for everyone and each guard returned
-- before checking anything. A signed-in customer could still set their own
-- users.role to 'admin', or their own credit_balance, straight from the browser.
--
-- As SECURITY INVOKER, current_user is the real caller: 'authenticated' or
-- 'anon' for the browser, 'service_role' for the server, and the owner for
-- writes made by other SECURITY DEFINER functions such as sync_order_stats,
-- which therefore stay exempt as 068 intended. my_role() keeps its own
-- SECURITY DEFINER, so the role lookup still works.
--
-- Requires 068 and 069. Idempotent.

alter function public.guard_users_columns() security invoker;
alter function public.guard_clients_columns() security invoker;
alter function public.guard_orders_columns() security invoker;
alter function public.guard_designers_columns() security invoker;

-- The guards now run as the caller, so the caller must be able to run the
-- helpers. The row policies already need my_role() for signed-in users.
grant execute on function public.is_end_user_request() to anon, authenticated, service_role;
grant execute on function public.my_role() to authenticated;

notify pgrst, 'reload schema';

-- ============================================================
-- VERIFY (read-only)
-- ============================================================
-- Four rows, security_definer = false in each.
select proname, prosecdef as security_definer
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('guard_users_columns', 'guard_clients_columns',
                  'guard_orders_columns', 'guard_designers_columns')
order by proname;

-- Four triggers, all enabled ('O').
select tgrelid::regclass as table_name, tgname, tgenabled
from pg_trigger
where tgname in ('trg_guard_users_columns', 'trg_guard_clients_columns',
                 'trg_a_guard_orders_columns', 'trg_a_guard_designers_columns')
order by 1;

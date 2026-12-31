-- ============================================================
-- Migration 072: count what a customer spent once
-- ============================================================
-- clients.ltv ("Total spent") was added to twice for every order: by this
-- trigger when the order was delivered, and by the app when its invoice was
-- paid. A customer with one $30 order showed $60.
--
-- The app keeps doing it, since only a payment is money spent. The trigger
-- stops, and the totals are worked out again from the paid invoices.
--
-- Idempotent.

begin;

create or replace function public.sync_order_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- When delivered: designer completed_orders. Money is counted on payment.
  if new.status = 'delivered' and (old.status is null or old.status <> 'delivered') then
    if new.designer_id is not null then
      update public.designers
      set completed_orders = completed_orders + 1, updated_at = now()
      where id = new.designer_id;
    end if;

    new.delivered_at = now();
  end if;

  -- When assigned: increment designer total_orders
  if new.status = 'assigned' and (old.status is null or old.status <> 'assigned') then
    if new.designer_id is not null then
      update public.designers
      set total_orders = total_orders + 1, updated_at = now()
      where id = new.designer_id;
    end if;
    new.assigned_at = now();
  end if;

  -- When in_progress: set timestamp
  if new.status = 'in_progress' and (old.status is null or old.status <> 'in_progress') then
    new.in_progress_at = now();
  end if;

  return new;
end; $$;

update public.clients c
set ltv = t.paid,
    -- 'vip' can be given by hand, so it is left alone.
    tier = case
             when c.tier = 'vip' or t.paid >= 500 then 'vip'::public.client_tier
             when t.paid >= 50 then 'active'::public.client_tier
             else 'new'::public.client_tier
           end,
    updated_at = now()
from (
  select cl.id, coalesce(sum(i.amount) filter (where i.status = 'paid'), 0) as paid
  from public.clients cl
  left join public.invoices i on i.client_id = cl.id
  group by cl.id
) t
where t.id = c.id
  and c.ltv is distinct from t.paid;

commit;

-- ============================================================
-- VERIFY (read-only): expect zero rows
-- ============================================================
select c.id, c.company_name, c.ltv, coalesce(sum(i.amount), 0) as paid
from public.clients c
left join public.invoices i on i.client_id = c.id and i.status = 'paid'
group by c.id
having c.ltv <> coalesce(sum(i.amount), 0);

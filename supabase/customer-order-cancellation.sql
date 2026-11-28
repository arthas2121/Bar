-- ACE BAR: customer cancellation support
-- Run in Supabase Dashboard > SQL Editor.
-- Customers can cancel only their own orders while status is still "received".
-- Clearing "My orders" in the website only clears the customer's local device history.

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check
  check (status in ('received','preparing','ready','cancelled'));

create or replace function public.cancel_customer_order(
  p_order_id uuid,
  p_tracking_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare changed_id uuid;
begin
  update public.orders
     set status = 'cancelled'
   where id = p_order_id
     and tracking_token = p_tracking_token
     and status = 'received'
  returning id into changed_id;

  if changed_id is null then
    return jsonb_build_object('ok', false, 'message', 'Order not found or no longer cancellable');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.cancel_customer_order(uuid,text) from public;
grant execute on function public.cancel_customer_order(uuid,text) to anon, authenticated;

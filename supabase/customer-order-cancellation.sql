-- ACE BAR: customer cancellation support
-- Run in Supabase Dashboard > SQL Editor.
-- Customers can cancel their own received or ready orders. Preparing orders are protected.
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
     and status in ('received','ready')
  returning id into changed_id;

  if changed_id is null then
    if exists (select 1 from public.orders where id = p_order_id and tracking_token = p_tracking_token and status = 'preparing') then
      return jsonb_build_object('ok', false, 'message', 'Order is almost ready and cannot be cancelled while preparing');
    end if;
    return jsonb_build_object('ok', false, 'message', 'Order not found or no longer cancellable');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.cancel_customer_order(uuid,text) from public;
grant execute on function public.cancel_customer_order(uuid,text) to anon, authenticated;

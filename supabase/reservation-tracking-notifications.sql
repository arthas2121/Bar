-- Ace Bar reservation tracking + notification support.
-- Run once in Supabase SQL Editor.

alter table public.bar_reservations
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists access_token uuid;

create unique index if not exists bar_reservations_access_token_uidx
  on public.bar_reservations(access_token)
  where access_token is not null;

create or replace function public.get_customer_reservation(p_access_token uuid)
returns table (
  id uuid, guest_name text, email text, phone text,
  reservation_date date, reservation_time time,
  party_size integer, notes text, status text, created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select r.id,r.guest_name,r.email,r.phone,r.reservation_date,r.reservation_time,
         r.party_size,r.notes,r.status,r.created_at
  from public.bar_reservations r
  where r.access_token = p_access_token
  limit 1;
$$;

revoke all on function public.get_customer_reservation(uuid) from public;
grant execute on function public.get_customer_reservation(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

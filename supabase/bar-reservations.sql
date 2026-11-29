-- Ace Bar: create the customer reservation request table.
-- Safe to run more than once.

create table if not exists public.bar_reservations (
  id uuid primary key default gen_random_uuid(),
  guest_name text not null,
  contact text not null,
  reservation_date date not null,
  reservation_time time not null,
  party_size integer not null check (party_size between 1 and 30),
  notes text,
  status text not null default 'requested'
    check (status in ('requested','confirmed','declined')),
  created_at timestamptz not null default now()
);

alter table public.bar_reservations enable row level security;

drop policy if exists "Guests can request reservations" on public.bar_reservations;
create policy "Guests can request reservations"
on public.bar_reservations
for insert
to anon, authenticated
with check (true);

drop policy if exists "Staff manage reservations" on public.bar_reservations;
create policy "Staff manage reservations"
on public.bar_reservations
for all
to authenticated
using (
  exists (
    select 1
    from public.staff_users s
    where s.user_id = auth.uid()
      and s.is_active = true
  )
)
with check (
  exists (
    select 1
    from public.staff_users s
    where s.user_id = auth.uid()
      and s.is_active = true
  )
);

grant usage on schema public to anon, authenticated;
grant insert on public.bar_reservations to anon, authenticated;
grant select, update, delete on public.bar_reservations to authenticated;

notify pgrst, 'reload schema';

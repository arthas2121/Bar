-- Ace Bar: allow reservation cancellation.
alter table public.bar_reservations
  drop constraint if exists bar_reservations_status_check;

alter table public.bar_reservations
  add constraint bar_reservations_status_check
  check (status in ('requested','confirmed','declined','cancelled'));

grant delete on public.bar_reservations to authenticated;
notify pgrst, 'reload schema';

-- Ace Bar: restore staff access to DYOD bartender feedback.
-- RLS still limits access to active staff users.

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.dyod_feedback to authenticated;

alter table public.dyod_feedback enable row level security;

drop policy if exists "Approved staff can manage DYOD feedback" on public.dyod_feedback;
create policy "Approved staff can manage DYOD feedback"
on public.dyod_feedback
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

notify pgrst, 'reload schema';

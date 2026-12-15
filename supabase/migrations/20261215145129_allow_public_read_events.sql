create policy "Anyone can read events"
on public.events
for select
to anon, authenticated
using (true);

-- Day 9 Part 2: event owners and Row Level Security.
-- Everyone can still read all events. Only signed-in users can create events
-- (always with their own user_id) and they can delete only their own events.

-- 1) Owner column: existing events stay NULL; new events get the creator's Supabase Auth user ID
alter table public.events
  add column user_id uuid references auth.users (id);
alter table public.events
  alter column user_id set default auth.uid();
create index events_user_id_idx on public.events (user_id);

-- 2) Creating events: signed-in users only, and only with their own user_id
drop policy "Anyone can create events" on public.events;
revoke insert on public.events from anon;
create policy "Signed-in users can create their own events" on public.events
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (banner_url is null
         or banner_url like 'https://ejakcbcuufdykbybfiso.supabase.co/storage/v1/object/public/event-banners/%')
  );

-- 3) Deleting: users can delete only their own events
grant delete on public.events to authenticated;
create policy "Users can delete their own events" on public.events
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- 4) Banner uploads: signed-in users only (same file-type rules as before)
drop policy "Anyone can upload event banners" on storage.objects;
create policy "Signed-in users can upload event banners" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'event-banners'
    and lower(storage.extension(name)) = any (array['jpg','jpeg','png','webp','gif'])
  );

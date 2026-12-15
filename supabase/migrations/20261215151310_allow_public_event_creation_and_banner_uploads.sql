grant insert (title, description, category, area, venue,
              event_date, start_time, end_time, is_free,
              ticket_price, banner_url)
on public.events to anon, authenticated;

create policy "Anyone can create events"
on public.events
for insert
to anon, authenticated
with check (
  banner_url is null
  or banner_url like 'https://ejakcbcuufdykbybfiso.supabase.co/storage/v1/object/public/event-banners/%'
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-banners', 'event-banners', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

create policy "Anyone can upload event banners"
on storage.objects
for insert
to anon, authenticated
with check (
  bucket_id = 'event-banners'
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'gif')
);

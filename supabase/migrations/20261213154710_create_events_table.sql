create table public.events (
  id          uuid        primary key default gen_random_uuid(),
  title       text        not null check (length(trim(title)) > 0),
  description text,
  category    text        not null check (length(trim(category)) > 0),
  area        text        not null check (length(trim(area)) > 0),
  venue       text        not null check (length(trim(venue)) > 0),
  event_date  date        not null,
  start_time  time        not null,
  end_time    time,
  is_free     boolean     not null,
  created_at  timestamptz not null default now()
);

alter table public.events enable row level security;

create index events_event_date_idx on public.events (event_date);
create index events_category_idx   on public.events (category);
create index events_area_idx       on public.events (area);

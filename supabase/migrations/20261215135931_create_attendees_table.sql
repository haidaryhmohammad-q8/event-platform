create table public.attendees (
  id            uuid        primary key default gen_random_uuid(),
  event_id      uuid        not null references public.events (id),
  full_name     text        not null,
  email         text        not null,
  phone         text,
  registered_at timestamptz not null default now()
);

alter table public.attendees enable row level security;

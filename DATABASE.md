# Database

The Event Platform uses a Supabase (PostgreSQL) database to store local events in Kuwait.

The migrations that created this schema are saved in `supabase/migrations/`:

- [`20261213154710_create_events_table.sql`](supabase/migrations/20261213154710_create_events_table.sql) creates `events`.
- [`20261215135931_create_attendees_table.sql`](supabase/migrations/20261215135931_create_attendees_table.sql) creates `attendees`.
- [`20261215143947_add_ticket_price_to_events.sql`](supabase/migrations/20261215143947_add_ticket_price_to_events.sql) adds `ticket_price` to `events`.
- [`20261215145129_allow_public_read_events.sql`](supabase/migrations/20261215145129_allow_public_read_events.sql) adds the public read policy on `events`.
- [`20261215145359_grant_select_events_to_public_roles.sql`](supabase/migrations/20261215145359_grant_select_events_to_public_roles.sql) grants read access on `events` to the public roles.

## Tables at a glance

| Table       | One row is…                         |
|-------------|-------------------------------------|
| `events`    | One event                           |
| `attendees` | One person attending one event      |

```
events (1) ──────< attendees (many)
  id  ◄──────────── event_id
```

One event can have many attendees. Each attendee row belongs to exactly one event.

## Table: `public.events`

Each row is one event.

| Column        | Type          | Required | Default             | Why it exists |
|---------------|---------------|----------|---------------------|---------------|
| `id`          | `uuid`        | Yes      | `gen_random_uuid()` | Unique ID for each event (primary key). Generated automatically. |
| `title`       | `text`        | Yes      |                     | The event's name, shown in listings. Cannot be blank. |
| `description` | `text`        | No       |                     | Optional longer details about the event. |
| `category`    | `text`        | Yes      |                     | Type of event (for example music, sports, food). Used for filtering. Cannot be blank. |
| `area`        | `text`        | Yes      |                     | Area of Kuwait where the event happens (for example Salmiya, Kuwait City). Used for filtering. Cannot be blank. |
| `venue`       | `text`        | Yes      |                     | The specific place the event is held. Cannot be blank. |
| `event_date`  | `date`        | Yes      |                     | The day the event happens. Used for filtering by date. |
| `start_time`  | `time`        | Yes      |                     | The time the event starts. |
| `end_time`    | `time`        | No       |                     | The time the event ends, if known. It is not required to be later than `start_time`, because events can run past midnight. |
| `is_free`     | `boolean`     | Yes      |                     | Whether the event is free (`true`) or paid (`false`). Used for filtering. Has no default, so every event must state it. |
| `created_at`  | `timestamptz` | Yes      | `now()`             | When the row was added. Set automatically. |
| `ticket_price` | `numeric(10,3)` | No     |                     | Ticket price in Kuwaiti Dinar (KWD). Three decimal places because 1 KWD = 1,000 fils; up to 9,999,999.999. `numeric` stores exact values, so prices never get rounding errors. Added later by its own migration. |

`ticket_price` is not linked to `is_free` by any rule: the database does not stop a free event
from having a price above zero. Keeping the two consistent is up to whoever adds the data.

### Constraints

- **Primary key** `events_pkey` on `id`.
- **Not blank checks**: `title`, `category`, `area` and `venue` must contain more than just spaces
  (`events_title_check`, `events_category_check`, `events_area_check`, `events_venue_check`).

### Indexes

These make filtering fast as the table grows:

| Index                    | Column       | Used for |
|--------------------------|--------------|----------|
| `events_event_date_idx`  | `event_date` | Filtering by date |
| `events_category_idx`    | `category`   | Filtering by category |
| `events_area_idx`        | `area`       | Filtering by area |

`is_free` has no index: it has only two values, so an index would rarely help.

### Row Level Security (RLS)

RLS is **enabled**. The public website reads events with Supabase's public (publishable) key, as
the `anon` role. Two separate locks both have to allow it:

1. **Table privilege (GRANT)**: may this role use the table at all? This project does not give new
   tables any privileges automatically, so read access was granted explicitly:

   ```sql
   grant select on public.events to anon, authenticated;
   ```

2. **RLS policy**: which rows may it see? One policy allows reading every event:

   ```sql
   create policy "Anyone can read events"
   on public.events
   for select
   to anon, authenticated
   using (true);
   ```

Only reading is allowed. There is no `insert`, `update` or `delete` privilege or policy for the
public roles, so the website and its visitors cannot add, change or remove events. Only admin access
(the service role or the Supabase dashboard) can do that.

**Verified on 2026-12-15** with the publishable key, through the Supabase API:

| Action               | Result |
|----------------------|--------|
| Read `events`        | Allowed: returns all 3 events |
| Insert into `events` | Refused (`permission denied`) |
| Update `events`      | Refused (`permission denied`) |
| Delete from `events` | Refused (`permission denied`) |
| Read `attendees`     | Refused (`permission denied`) |
| Insert into `attendees` | Refused (`permission denied`) |

## Table: `public.attendees`

Each row is one person attending one event.

| Column          | Type          | Required | Default             | Why it exists |
|-----------------|---------------|----------|---------------------|---------------|
| `id`            | `uuid`        | Yes      | `gen_random_uuid()` | Unique ID for each registration (primary key). Generated automatically. |
| `event_id`      | `uuid`        | Yes      |                     | The event this person is attending. Links to `events.id` (foreign key). |
| `full_name`     | `text`        | Yes      |                     | The attendee's name. |
| `email`         | `text`        | Yes      |                     | How to contact the attendee. |
| `phone`         | `text`        | No       |                     | Optional phone number. Stored as text so it can keep a leading `+` or zeros. |
| `registered_at` | `timestamptz` | Yes      | `now()`             | When the person registered. Set automatically. |

### How it connects to `events`

- **Foreign key** `attendees_event_id_fkey`: `attendees.event_id` must match an `id` that exists in
  `events`. The database rejects an attendee for an event that does not exist.
- **One-to-many**: one event can have many attendees, and each attendee row belongs to one event.
  The link is stored on the "many" side (`attendees`). The `events` table itself did not change.
- **Deleting an event**: the foreign key uses PostgreSQL's default behaviour (`NO ACTION`). An event
  that still has attendees cannot be deleted; its attendees must be removed first.

### Constraints and indexes

- **Primary key** `attendees_pkey` on `id` (this also creates the only index on the table).
- **Foreign key** `attendees_event_id_fkey` on `event_id`, referencing `events(id)`.
- No other validation rules, uniqueness rules or indexes, to keep the table simple.

### Row Level Security (RLS)

RLS is **enabled** with **no policies**, and the public roles have **no read or write privileges** on
this table. Nothing can be read or written through the public Supabase API; only admin access can
use the table. This is deliberate: the table holds personal data (names, emails, phone numbers).
The public read access added for `events` does not apply here.

## Sample data

Three sample events were added with [`supabase/seed.sql`](supabase/seed.sql).
`id` and `created_at` were generated by the database.

All times are Kuwait local time. `start_time` and `end_time` are plain clock times with no
time zone, so they are stored exactly as written. `created_at` is stored with its time zone
and is shown here in Kuwait time (UTC+3).

| Title                  | Category   | Area        | Venue           | Date       | Start | End   | Free |
|------------------------|------------|-------------|-----------------|------------|-------|-------|------|
| AI Workshop            | Technology | Salmiya     | Training Center | 2026-12-17 | 17:00 | 20:00 | Yes  |
| Winter Family Festival | Family     | Wafra       | Wafra Farm      | 2026-12-18 | 15:00 | 21:00 | Yes  |
| Photography Workshop   | Education  | Kuwait City | Kuwait Towers   | 2026-12-19 | 16:00 | 18:00 | No   |

Running `seed.sql` again would add duplicate copies of these events, because it has no
check for existing rows.

This table and `seed.sql` show the data as it was first inserted. The AI Workshop's start time
was later changed to 18:00; see [Data changes](#data-changes).

## Questions

Both queries are read-only `SELECT`s, saved in [`supabase/queries.sql`](supabase/queries.sql).
They read the live table, so their answers change as events are added or dates pass.
The answers below are the actual results from running them on 2026-12-13 at 18:58 Kuwait time.

### 1. What are the free upcoming events, sorted by date?

```sql
select title, area, venue, event_date, start_time
from public.events
where is_free = true
  and (
    event_date > (now() at time zone 'Asia/Kuwait')::date
    or (
      event_date = (now() at time zone 'Asia/Kuwait')::date
      and start_time >= (now() at time zone 'Asia/Kuwait')::time
    )
  )
order by event_date, start_time;
```

**How it works:**
- `is_free = true` keeps only free events.
- "Upcoming" means the event has not started yet. `now() at time zone 'Asia/Kuwait'` gives the
  current Kuwait date and time, whatever time zone the database server uses. An event counts if
  its date is after today, or it is today and its start time has not passed.
- Results are sorted by date, then by start time.

**Answer:**

| Title                  | Area    | Venue           | Date       | Start time |
|------------------------|---------|-----------------|------------|------------|
| AI Workshop            | Salmiya | Training Center | 2026-12-17 | 17:00      |
| Winter Family Festival | Wafra   | Wafra Farm      | 2026-12-18 | 15:00      |

The Photography Workshop is not listed because it is not free.

This answer was taken before the AI Workshop's start time changed to 18:00 (see
[Data changes](#data-changes)). Running the query now would show 18:00 for it.

### 2. How many events are available in each category?

```sql
select category, count(*) as total_events
from public.events
group by category
order by total_events desc, category;
```

**How it works:**
- `group by category` puts events with the same category together.
- `count(*)` counts the events in each group.
- Results show the biggest categories first, then alphabetically when counts are equal.
- This counts all events in the table, past and future.

**Answer:**

| Category   | Total events |
|------------|--------------|
| Education  | 1            |
| Family     | 1            |
| Technology | 1            |

Each category has one event, so they are listed alphabetically.

## Data changes

Changes made to existing rows after they were first inserted.

### 2026-12-15: AI Workshop start time changed from 17:00 to 18:00

```sql
update public.events
set start_time = '18:00'
where id = '66758e3e-9f25-4d76-a680-f46e8e04da28';
```

**How it works:**
- `set start_time = '18:00'` changes only the start time (Kuwait local time). Every other column
  keeps its value, including `end_time` (20:00).
- `where id = '…'` targets the AI Workshop by its unique ID, so only that one row can change.

**Verified after running:**
- The AI Workshop now starts at 18:00. All of its other fields are exactly as before.
- The Winter Family Festival and Photography Workshop are completely unchanged.
- The table still has 3 events, and `attendees` still has 0 rows.

**AI Workshop after the change:**

| Title       | Area    | Venue           | Date       | Start | End   | Free |
|-------------|---------|-----------------|------------|-------|-------|------|
| AI Workshop | Salmiya | Training Center | 2026-12-17 | 18:00 | 20:00 | Yes  |

### 2026-12-15: Added `ticket_price` and filled it for all three events

First the column was added (saved as a migration):

```sql
alter table public.events
add column ticket_price numeric(10,3);
```

Then each event's price was set by its unique ID:

```sql
update public.events
set ticket_price = case id
  when '66758e3e-9f25-4d76-a680-f46e8e04da28' then 0.000   -- AI Workshop
  when 'ff27de3e-3d9c-48ce-9735-23735fc80ce8' then 0.000   -- Winter Family Festival
  when '8e283502-e0fc-48bd-8d69-ca00c4b9079b' then 15.000  -- Photography Workshop
end
where id in (
  '66758e3e-9f25-4d76-a680-f46e8e04da28',
  'ff27de3e-3d9c-48ce-9735-23735fc80ce8',
  '8e283502-e0fc-48bd-8d69-ca00c4b9079b'
);
```

**How it works:**
- `alter table ... add column` adds the new column. Existing rows start with no value (`null`).
- `case id ... end` gives each event its own price, picked by its unique ID.
- `where id in (...)` limits the change to exactly these three rows. Only `ticket_price` is set.

**Verified after running:**
- `ticket_price` has type `numeric(10,3)`, is optional and has no default.
- All other columns in all three rows are exactly as before.
- The table still has 3 events, and `attendees` still has 0 rows.

| Title                  | Free | Ticket price (KWD) |
|------------------------|------|--------------------|
| AI Workshop            | Yes  | 0.000              |
| Winter Family Festival | Yes  | 0.000              |
| Photography Workshop   | No   | 15.000             |

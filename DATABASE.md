# Database

The Event Platform uses a Supabase (PostgreSQL) database to store local events in Kuwait.

The migration that created this schema is saved in
[`supabase/migrations/20261213154710_create_events_table.sql`](supabase/migrations/20261213154710_create_events_table.sql).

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

RLS is **enabled** and there are **no policies yet**. This means nothing can be read or written
through the public Supabase API (the `anon` and `authenticated` roles). Only admin access
(the service role or the Supabase dashboard) can use the table. A read policy must be added
before the website can show events.

# Database

The Event Platform uses a Supabase (PostgreSQL) database to store local events in Kuwait.

The migrations that created this schema are saved in `supabase/migrations/`:

- [`20261213154710_create_events_table.sql`](supabase/migrations/20261213154710_create_events_table.sql) creates `events`.
- [`20261215135931_create_attendees_table.sql`](supabase/migrations/20261215135931_create_attendees_table.sql) creates `attendees`.
- [`20261215143947_add_ticket_price_to_events.sql`](supabase/migrations/20261215143947_add_ticket_price_to_events.sql) adds `ticket_price` to `events`.
- [`20261215145129_allow_public_read_events.sql`](supabase/migrations/20261215145129_allow_public_read_events.sql) adds the public read policy on `events`.
- [`20261215145359_grant_select_events_to_public_roles.sql`](supabase/migrations/20261215145359_grant_select_events_to_public_roles.sql) grants read access on `events` to the public roles.
- [`20261215151302_add_banner_url_to_events.sql`](supabase/migrations/20261215151302_add_banner_url_to_events.sql) adds `banner_url` to `events`.
- [`20261215151310_allow_public_event_creation_and_banner_uploads.sql`](supabase/migrations/20261215151310_allow_public_event_creation_and_banner_uploads.sql) lets visitors create events, creates the `event-banners` Storage bucket and lets visitors upload new banner images.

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
| `banner_url`  | `text`        | No       |                     | Public URL of the event's banner image in the `event-banners` Storage bucket. Empty (`null`) when the event has no image. Must point to that bucket (see the insert policy below). |
| `user_id`     | `uuid`        | No       | `auth.uid()`        | Who created the event: the Supabase Auth user ID of the signed-in user, filled in **automatically** by the database (the website never sends it). Links to `auth.users(id)`. Empty (`null`) for the 5 events created before accounts existed (Day 9). |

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
| `events_user_id_idx`     | `user_id`    | Checking event ownership in the RLS policies |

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

3. **Creating events (signed-in users only, Day 9)**: only the `authenticated` role (a signed-in
   user) may insert, and only these columns. `id`, `created_at` and `user_id` are always set by
   the database, so nobody can create an event in someone else's name:

   ```sql
   grant insert (title, description, category, area, venue,
                 event_date, start_time, end_time, is_free,
                 ticket_price, banner_url)
   on public.events to authenticated;

   create policy "Signed-in users can create their own events"
   on public.events
   for insert
   to authenticated
   with check (
     user_id = (select auth.uid())
     and (banner_url is null
          or banner_url like 'https://ejakcbcuufdykbybfiso.supabase.co/storage/v1/object/public/event-banners/%')
   );
   ```

   `user_id` gets its default `auth.uid()`, which is the signed-in user's ID. The policy checks
   it again, and also only accepts an empty `banner_url` or a link into this project's
   `event-banners` bucket.

4. **Deleting events (owners only, Day 9)**:

   ```sql
   grant delete on public.events to authenticated;

   create policy "Users can delete their own events"
   on public.events
   for delete
   to authenticated
   using (user_id = (select auth.uid()));
   ```

   Other people's events are invisible to `delete`, so trying to delete them removes 0 rows. The
   5 older events have no owner (`user_id` is `null`), so nobody can delete them from the website,
   only from the Supabase dashboard.

**Summary of the 3 policies on `events`:**

| Policy | Action | Who | Rule |
|--------|--------|-----|------|
| Anyone can read events | `SELECT` | visitors and signed-in users | every event (public browsing) |
| Signed-in users can create their own events | `INSERT` | signed-in users | `user_id` must be their own ID |
| Users can delete their own events | `DELETE` | signed-in users | only events where `user_id` is their own ID |

There is no `update` privilege or policy, so nobody can edit events from the website. Visitors who
are not signed in can only read. Unlike the other class projects (where users see only their own
rows), **everyone sees all events**: what RLS protects here is who can create and delete them.

Day 9 history: the Day 8 policy "Anyone can create events" and the visitors' (`anon`) insert grant
were removed in migration `20261219120000_add_event_owners_and_rls.sql`.

**Verified on 2026-12-19** in the database, acting as a visitor (`anon`), as the signed-in account
and as a made-up second user. Every test ran in a sub-transaction that was rolled back, used only
temporary test events, and left the real data unchanged (same fingerprints before and after):

| # | Test | Result |
|---|------|--------|
| 1 | Visitor reads events | Allowed: sees all 5 events |
| 2 | Visitor creates an event | Refused: permission error (`42501`) |
| 3 | Signed-in user creates an event | Allowed: `user_id` set to their own ID automatically |
| 4 | Signed-in user sends someone else's `user_id` | Refused: permission error (`42501`) |
| 5 | Another user deletes my event | Blocked by RLS: 0 rows deleted |
| 6 | Owner deletes their own event | Allowed: 1 row deleted |
| 7 | Signed-in user deletes an event with no owner | Blocked by RLS: 0 rows deleted |
| 8 | Visitor deletes an event | Refused: permission error (`42501`) |
| 9 | Signed-in user edits an event | Refused: permission error (`42501`) |

No unexpected errors. `attendees` stays fully private (no privileges for visitors or signed-in
users).

## Storage: `event-banners`

Banner images for events are stored in a Supabase Storage bucket. The image's public URL is saved
in `events.banner_url`.

### The bucket

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-banners', 'event-banners', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
```

| Setting              | Value | Why |
|----------------------|-------|-----|
| `public`             | `true` | Anyone can view an image through its public URL, so it can be shown on event cards. |
| `file_size_limit`    | `5242880` (5 MB) | Supabase itself rejects bigger files, even if someone skips the website's own check. |
| `allowed_mime_types` | JPEG, PNG, WebP, GIF | Supabase itself rejects other file types. SVG is excluded on purpose because it can contain scripts. |

### Upload policy

```sql
create policy "Signed-in users can upload event banners"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'event-banners'
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'gif')
);
```

- **Only `insert`, signed-in users only** (since Day 9; on Day 8 anyone could upload): new files
  only, and only with an image file extension.
- **No `update` or `delete` policy**: nobody can replace (overwrite) or remove a file from the
  website. Deleting an event therefore leaves its image in the bucket.
- The website names each file with a random UUID (for example `893e0f15-….png`), so uploads never
  clash with each other.

> If an image uploads but the event then fails to save, the image stays in the bucket without an
> event.

### How the website uses it

1. The Create Event form (`/events/new`) checks the image first: JPG, PNG, WebP or GIF, 5 MB or
   smaller. Otherwise it shows a friendly message and does not upload.
2. It uploads the image to `event-banners` (the button shows "Uploading image…"), then creates the
   event with the image's public URL in `banner_url` ("Creating event…").
3. Event cards show the banner image, or a grey placeholder when `banner_url` is empty.

### Test results (2026-12-15)

The two test events and the test image were kept on purpose so they can be checked in Supabase and
on the website.

| Test | Where | Result |
|------|-------|--------|
| Upload a 36 KB PNG and create **Night Market Test** (paid, 3.500 KWD) | Website | Passed: file stored as `893e0f15-9420-4433-b3c4-8c78ab1eb5cd.png`, `banner_url` saved, image shown on the card |
| Create **Beach Cleanup Test** without an image (free) | Website | Passed: `banner_url` is `null`, placeholder shown on the card |
| Choose a 6 MB file | Website | Rejected: "Image must be 5 MB or smaller." Submit button disabled |
| Choose a text file | Website | Rejected: "Please choose a JPG, PNG, WebP or GIF image." |
| Upload a 6 MB file | Storage API | Rejected: 413 `EntityTooLarge` |
| Upload `text/plain` (as `.txt` and as `.png`) | Storage API | Rejected: 415 `InvalidMimeType` |
| Upload an SVG | Storage API | Rejected: 415 `InvalidMimeType` |
| Upload an image named `.exe` | Storage API | Rejected: row-level security |
| Overwrite the test image (PUT, and upsert) | Storage API | Rejected: row-level security |
| Upload again with the same name | Storage API | Rejected: 409 `KeyAlreadyExists` |
| Delete the test image (single and bulk) | Storage API | Not deleted; the image is still there |
| Open the image's public URL | Browser / API | Works: HTTP 200, `image/png` |
| The 3 original events | Database | Unchanged (compared with a snapshot); `banner_url` is empty |

## Accounts: Supabase Auth (Day 9)

Users sign up and log in with an email and password (Supabase Auth). Accounts are stored by
Supabase in `auth.users`; this project adds no table of its own for them.

- Email confirmation is turned **off** for the class exercise, so a new account can log in at once.
  Turn it back on (Authentication → Sign In / Providers → Email) for a real launch.
- Website pages: `/signup`, `/login`, and a **Log out** button in the header. The session is kept in
  the browser, and requests are then made as that user (`authenticated` role with their user ID).
- `/events/new` (Create event) is for signed-in users only. Visitors are sent to `/login` and come
  back after logging in.
- Each event card shows a **Delete** button only to the event's creator (the database enforces the
  same rule; see the `events` policies above).

## Edge Function: `generate-event-description`

Writes a two-sentence description for a new event with a free AI model, so the Create Event form
can fill in the description automatically. The code is in
[`supabase/functions/generate-event-description/index.ts`](supabase/functions/generate-event-description/index.ts).

```
Browser ──► Supabase: /functions/v1/generate-event-description ──► OpenRouter (free model)
            (the OpenRouter key is read here, from Supabase Secrets)
```

The website only ever calls Supabase. It never contacts OpenRouter and never sees the OpenRouter key.

### What it does

1. Accepts `POST` with JSON `{ "title", "area", "venue" }`. Each must be text of 1–120 characters,
   otherwise it returns **400**.
2. Reads `OPENROUTER_API_KEY` from **Supabase Edge Function Secrets** (`Deno.env.get`). If it is
   missing it returns **500** with a general message.
3. Asks OpenRouter for exactly two English sentences based only on the title, area and venue, with
   no invented dates, prices or people. Reasoning is turned off (`effort: "none"`) because two
   sentences don't need it, and the reply is limited to `max_tokens: 2000`.
4. Models, tried in order, **free only**:
   - `google/gemma-4-31b-it:free`
   - `nvidia/nemotron-3.5-lightning:free`, a free fallback used only if the first fails.

   The code refuses any model whose name does not end in `:free`, so it can never use a paid model.
   Each model has 25 seconds.
5. Cleans the reply (removes quotes and formatting, keeps the first two sentences) and returns
   `{ "description": "…" }`. If both models fail it returns **502**
   `{ "error": "Could not generate a description right now." }`.
6. Logs only short status lines such as `OpenRouter … returned HTTP 429`, never the key and never
   OpenRouter's full reply.

### Access permissions (current)

| Check | Setting | Effect |
|-------|---------|--------|
| Supabase gateway | `verify_jwt = true` | Supabase rejects calls without a valid project key before the code runs. Tested: the project's publishable key (`sb_publishable_…`) **is accepted** with `verify_jwt` on, so it did not need to be turned off. No key → 401, wrong key → 401. |
| Key check in the code | `apikey` header must be the project's public key | A second check inside the function. |
| CORS | `https://event-platform-lyart-five.vercel.app` and `http://localhost:<any port>` | Browsers on other websites cannot read the function's replies. |
| Method | `POST` only (plus `OPTIONS` for CORS) | Other methods → 405. |
| Database | none | The function does not read or write any table or Storage file. |

> **Public for now:** the publishable key is public by design (every visitor's browser has it), so
> anyone who knows the website can call this function and use up the free OpenRouter allowance.
> They cannot see the OpenRouter key or change any data. This should be locked down later, for
> example with authentication or rate limiting.

### Where the OpenRouter key is (and is not)

| Place | Key present? |
|-------|--------------|
| Supabase Edge Function Secrets (`OPENROUTER_API_KEY`) | **Yes, only here** |
| Function source code / GitHub (whole history) | No: the code only reads the secret by name |
| `.env.local`, Vercel environment variables | No: Vercel only has `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Website JavaScript bundles | No: no mention of OpenRouter at all |
| Browser requests | No: the browser sends only `apikey`, `content-type`, `x-client-info` and the title/area/venue to Supabase |
| Edge Function logs | No: checked all 54 log lines |

**Why the key must not be written in the source code:** the function's code is saved in this
public GitHub repository. A key written in it would be readable by anyone on the internet, and
would stay in the git history even after being deleted from the file. Automated bots scan public
repositories for keys within minutes. Someone could then use the key for their own AI requests:
using up the account's free limits, running up charges if paid credits or models are ever enabled,
or getting the account suspended for abuse. Changing the key would then mean editing and
redeploying code, instead of just updating the secret in Supabase.

### How the website uses it

On the Create Event form (`/events/new`):

- When the title, area and venue are all filled in and the user leaves one of those fields, the
  form calls the function. There is no extra button.
- While waiting, the form shows 🤔 "Writing a description…". The form stays fully usable.
- The description box is filled in automatically and can be edited.
- A description the user typed or edited themselves is **never** replaced.
- An AI description the user has not edited is replaced if the title or location changes.
- The same title and location are never sent twice. A newer request cancels an older one.
- If the function fails, the form says "Couldn't suggest a description. You can write your own."
  and everything else works as normal.

### Test results (2026-12-15)

| Test | Result |
|------|--------|
| Call with the publishable key, `verify_jwt` on | Works: 200 with two sentences, about 1–2 seconds |
| Call without a key / with a wrong key | Refused by Supabase: 401 |
| Missing venue / 130-character title / `GET` | 400 / 400 / 405 |
| Browser: fill title, area, venue | 🤔 shown, then the description filled in automatically |
| Browser: leave a field with unchanged values | No new request |
| Browser: change the venue (AI text not edited) | New description for the new venue |
| Browser: edit the AI text, then change the venue | Edited text kept; no request sent |
| Browser: type a description first, then fill the fields | No request sent; text kept |
| Browser: function fails (simulated 502) | Friendly message; manual description, image choice and the Create button all work |
| Browser network | Only `…supabase.co/functions/v1/generate-event-description`; no request to OpenRouter |
| Image checks still work | 6 MB file rejected; 36 KB PNG accepted |

No events were saved during these tests (the table still has 5 events).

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

import { Suspense } from "react";
import Image from "next/image";
import { connection } from "next/server";
import { supabase, type Event } from "@/lib/supabase";
import { DeleteEventButton } from "./delete-event-button";
import { UserMenu } from "./user-menu";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-16">
      <header className="mb-8 flex flex-col gap-4 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-50">
            Event Platform
          </h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Discover local events in Kuwait.
          </p>
        </div>
        <UserMenu />
      </header>

      <Suspense fallback={<p className="text-zinc-500">Loading events…</p>}>
        <EventList />
      </Suspense>
    </main>
  );
}

async function EventList() {
  // Read fresh data from Supabase on every request.
  await connection();

  const { data, error } = await supabase
    .from("events")
    .select(
      "id, title, description, category, area, venue, event_date, start_time, end_time, is_free, ticket_price, banner_url, user_id",
    )
    .order("event_date", { ascending: true })
    .order("start_time", { ascending: true });

  if (error) {
    return (
      <p
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
      >
        Could not load events right now. Please try again later.
      </p>
    );
  }

  const events = (data ?? []) as Event[];

  if (events.length === 0) {
    return <p className="text-zinc-500">No events yet.</p>;
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <li key={event.id}>
          <EventCard event={event} />
        </li>
      ))}
    </ul>
  );
}

function EventCard({ event }: { event: Event }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="relative aspect-[16/9] w-full bg-zinc-100 dark:bg-zinc-800">
        {event.banner_url ? (
          <Image
            src={event.banner_url}
            alt={`Banner for ${event.title}`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover"
          />
        ) : (
          <div
            role="img"
            aria-label="No banner image"
            className="flex h-full w-full items-center justify-center text-zinc-400 dark:text-zinc-500"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              className="h-10 w-10"
            >
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <circle cx="8.5" cy="9.5" r="1.5" />
              <path d="m21 16-5-5-9 9" />
            </svg>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {event.category}
          </span>
          <span
            className={
              event.is_free
                ? "text-sm font-semibold text-emerald-700 dark:text-emerald-400"
                : "text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            }
          >
            {formatPrice(event)}
          </span>
        </div>

        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          {event.title}
        </h2>

        {event.description && (
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {event.description}
          </p>
        )}

        <dl className="mt-4 space-y-1.5 text-sm text-zinc-700 dark:text-zinc-300">
          <div className="flex gap-2">
            <dt className="w-12 shrink-0 text-zinc-500">Date</dt>
            <dd>{formatDate(event.event_date)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-12 shrink-0 text-zinc-500">Time</dt>
            <dd>
              {formatTime(event.start_time)}
              {event.end_time && ` – ${formatTime(event.end_time)}`}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-12 shrink-0 text-zinc-500">Place</dt>
            <dd>
              {event.venue}, {event.area}
            </dd>
          </div>
        </dl>

        <div className="mt-auto">
          <DeleteEventButton
            eventId={event.id}
            ownerId={event.user_id}
            title={event.title}
          />
        </div>
      </div>
    </article>
  );
}

// "2026-12-17" -> "Thu, 17 Dec 2026". Parsed as UTC so the day never shifts.
function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

// "18:00:00" -> "18:00" (Kuwait local time, stored as a plain clock time).
function formatTime(time: string) {
  return time.slice(0, 5);
}

function formatPrice(event: Event) {
  if (event.is_free) return "Free";
  if (event.ticket_price == null) return "Paid";
  return `${Number(event.ticket_price).toFixed(3)} KWD`;
}

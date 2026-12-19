import type { Metadata } from "next";
import Link from "next/link";
import { CreateEventForm } from "./create-event-form";
import { RequireLogin } from "./require-login";

export const metadata: Metadata = {
  title: "Create event · Event Platform",
};

export default function NewEventPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6 sm:py-16">
      <Link
        href="/"
        className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        ← Back to events
      </Link>

      <h1 className="mt-4 mb-8 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        Create event
      </h1>

      <RequireLogin next="/events/new">
        <CreateEventForm />
      </RequireLogin>
    </main>
  );
}

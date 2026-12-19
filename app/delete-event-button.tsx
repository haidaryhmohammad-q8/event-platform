"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useUser } from "@/lib/use-user";

// Shown only on events the signed-in user created. The database enforces
// the same rule, so hiding the button is for convenience, not security.
export function DeleteEventButton({
  eventId,
  ownerId,
  title,
}: {
  eventId: string;
  ownerId: string | null;
  title: string;
}) {
  const { user } = useUser();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || !ownerId || user.id !== ownerId) return null;

  async function onDelete() {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) return;

    setBusy(true);
    setError(null);
    const { data, error: deleteError } = await supabase
      .from("events")
      .delete()
      .eq("id", eventId)
      .select("id");
    setBusy(false);

    // RLS hides rows you may not delete, so "0 rows" also means "not allowed".
    if (deleteError || !data || data.length === 0) {
      setError("We couldn't delete this event. Please try again.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
      <button
        type="button"
        onClick={onDelete}
        disabled={busy}
        className="inline-flex items-center rounded-full border border-red-200 px-4 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950"
      >
        {busy ? "Deleting…" : "Delete"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

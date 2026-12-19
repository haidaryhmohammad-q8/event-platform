"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useUser } from "@/lib/use-user";

const primaryButton =
  "inline-flex w-fit items-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300";
const secondaryButton =
  "inline-flex w-fit items-center rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800";

// Header actions: "Log in / Sign up" for visitors, or the user's email,
// "Create event" and "Log out" when signed in.
export function UserMenu() {
  const { user, loading } = useUser();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function logOut() {
    setSigningOut(true);
    await supabase.auth.signOut();
    setSigningOut(false);
    router.replace("/");
    router.refresh();
  }

  if (loading) {
    // Same height as the buttons, so the header doesn't jump.
    return <div aria-hidden className="h-10" />;
  }

  if (!user) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/login" className={secondaryButton}>
          Log in
        </Link>
        <Link href="/signup" className={primaryButton}>
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Signed in as{" "}
        <span className="font-medium text-zinc-900 dark:text-zinc-100">
          {user.email}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/events/new" className={primaryButton}>
          Create event
        </Link>
        <button
          type="button"
          onClick={logOut}
          disabled={signingOut}
          className={secondaryButton}
        >
          {signingOut ? "Logging out…" : "Log out"}
        </button>
      </div>
    </div>
  );
}

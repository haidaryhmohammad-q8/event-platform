import { Suspense } from "react";
import Link from "next/link";
import { AuthForm } from "./auth-form";

// Shared layout for the Log in and Sign up pages.
export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-4 py-10 sm:py-16">
      <Link
        href="/"
        className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        ← Back to events
      </Link>

      <h1 className="mt-4 mb-8 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        {mode === "signup" ? "Create an account" : "Log in"}
      </h1>

      {/* The form reads "?next=…" from the URL, so it renders in the browser. */}
      <Suspense>
        <AuthForm mode={mode} />
      </Suspense>
    </main>
  );
}

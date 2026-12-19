"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@/lib/use-user";

// Shows its children only to signed-in users. Visitors are sent to the
// Log in page, and come back here after logging in.
export function RequireLogin({
  next,
  children,
}: {
  next: string;
  children: ReactNode;
}) {
  const { user, loading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [loading, user, next, router]);

  if (!user) {
    return (
      <p role="status" className="text-sm text-zinc-500">
        {loading ? "Checking your account…" : "Redirecting to log in…"}
      </p>
    );
  }

  return children;
}

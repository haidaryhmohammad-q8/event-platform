import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY environment variable.",
  );
}

const isBrowser = typeof window !== "undefined";

// Uses the public (publishable) key: it can only do what RLS allows.
// In the browser it keeps the signed-in user's session (in localStorage), so
// requests are made as that user. On the server it never holds a session, so
// server-rendered pages only see public data.
export const supabase = createClient(url, key, {
  auth: {
    persistSession: isBrowser,
    autoRefreshToken: isBrowser,
    detectSessionInUrl: false,
  },
});

export const BANNER_BUCKET = "event-banners";
export const MAX_BANNER_BYTES = 5 * 1024 * 1024; // 5 MB, same as the bucket limit

// Same list as the bucket's allowed MIME types. Maps each type to the
// file extension used for the stored file name.
export const BANNER_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export type Event = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  area: string;
  venue: string;
  event_date: string;
  start_time: string;
  end_time: string | null;
  is_free: boolean;
  ticket_price: number | null;
  banner_url: string | null;
  user_id: string | null; // who created it; null for the original sample events
};

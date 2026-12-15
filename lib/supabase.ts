import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY environment variable.",
  );
}

// Uses the public (publishable) key: it can only do what RLS allows,
// which for this project is reading the events table.
export const supabase = createClient(url, key, {
  auth: { persistSession: false },
});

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
};

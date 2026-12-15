// Supabase Edge Function: generate-event-description
//
// Receives an event's title, area and venue, and returns a short
// two-sentence description written by a free OpenRouter model.
//
// The OpenRouter API key is read ONLY from Supabase Edge Function Secrets
// (OPENROUTER_API_KEY). It never appears in this file, in responses or in logs.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Only free models (":free" suffix). Tried in order; the second is a free
// fallback used only if the first fails. Never add a paid model here.
const MODELS = [
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
];

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MAX_FIELD_LENGTH = 120;
const TIMEOUT_MS = 25_000; // per model; free models can be slow

// Browsers may only call this function from the live website, or from a
// local development server (any localhost port).
const SITE_ORIGIN = "https://event-platform-lyart-five.vercel.app";
const LOCALHOST_ORIGIN = /^http:\/\/localhost:\d{1,5}$/;

function isAllowedOrigin(origin: string): boolean {
  return origin === SITE_ORIGIN || LOCALHOST_ORIGIN.test(origin);
}

// The project's public keys. These are public by design (the website ships
// them to every browser). Supabase already checks the key before the request
// reaches this function (verify_jwt = true); this is a second check.
const PUBLIC_KEYS = new Set(
  [
    "sb_publishable_1dko62BMIc5WDzx4nxYBlQ_aKiAZa6R",
    Deno.env.get("SUPABASE_ANON_KEY"),
  ].filter((k): k is string => Boolean(k)),
);

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  };
  if (origin && isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > MAX_FIELD_LENGTH) return null;
  return text;
}

// Keep plain text only, and at most the first two sentences.
function tidy(raw: string): string {
  const text = raw
    .replace(/[*_#`>]/g, "")
    .replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = text.match(/[^.!?]+[.!?]+/g);
  if (!sentences) return text;
  return sentences.slice(0, 2).join(" ").replace(/\s+/g, " ").trim();
}

async function askModel(
  model: string,
  apiKey: string,
  title: string,
  area: string,
  venue: string,
): Promise<string> {
  if (!model.endsWith(":free")) {
    throw new Error("Refusing to use a non-free model");
  }

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "Event Platform",
    },
    body: JSON.stringify({
      model,
      // Room for models that reason before answering; the reply itself is short.
      max_tokens: 2000,
      // Two sentences need no step-by-step thinking: turn reasoning off where
      // the model allows it, and never include it in the reply.
      reasoning: { effort: "none", exclude: true },
      temperature: 0.7,
      messages: [
        {
          role: "system",
          content:
            "You write short descriptions for local events in Kuwait. " +
            "Write exactly two sentences in English. " +
            "Use only the event title, area and venue you are given. " +
            "Do not invent dates, times, prices, people or other facts. " +
            "Reply with the two sentences only: no quotes, no lists, no formatting.",
        },
        {
          role: "user",
          content: `Event title: ${title}\nArea: ${area}\nVenue: ${venue}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) {
    // Log the status only: never the key, and not the upstream body.
    console.log(`OpenRouter ${model} returned HTTP ${res.status}`);
    throw new Error(`HTTP ${res.status}`);
  }

  const data = await res.json();
  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  const description = typeof content === "string" ? tidy(content) : "";
  if (!description) {
    console.log(
      `OpenRouter ${model} returned an empty description (finish_reason: ${choice?.finish_reason ?? "unknown"})`,
    );
    throw new Error("Empty description");
  }
  return description;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405, origin);
  }

  // Only requests that carry the project's public key.
  const apikey = req.headers.get("apikey") ?? "";
  if (!PUBLIC_KEYS.has(apikey)) {
    return json({ error: "Missing or invalid API key." }, 401, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Request body must be JSON." }, 400, origin);
  }

  const title = cleanText(body.title);
  const area = cleanText(body.area);
  const venue = cleanText(body.venue);
  if (!title || !area || !venue) {
    return json(
      {
        error:
          `title, area and venue are required (up to ${MAX_FIELD_LENGTH} characters each).`,
      },
      400,
      origin,
    );
  }

  const apiKey = Deno.env.get("OPENROUTER_API_KEY");
  if (!apiKey) {
    console.log("OPENROUTER_API_KEY secret is not set");
    return json({ error: "Description service is not available." }, 500, origin);
  }

  for (const model of MODELS) {
    try {
      const description = await askModel(model, apiKey, title, area, venue);
      return json({ description }, 200, origin);
    } catch (err) {
      const reason = !(err instanceof Error)
        ? "error"
        : err.name === "TimeoutError"
        ? "timeout"
        : err.message;
      console.log(`Model ${model} failed: ${reason}`);
    }
  }

  return json(
    { error: "Could not generate a description right now." },
    502,
    origin,
  );
});

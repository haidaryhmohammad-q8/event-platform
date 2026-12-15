"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

// Name of the Supabase Edge Function. The website only ever calls Supabase;
// the Edge Function talks to the AI service with a key kept in Supabase Secrets.
const FUNCTION_NAME = "generate-event-description";
const MAX_FIELD_LENGTH = 120; // same limit as the Edge Function
const REQUEST_TIMEOUT_MS = 60_000;

export type AiStatus = "idle" | "thinking" | "failed";

type Fields = { title: string; area: string; venue: string };

/**
 * Keeps the event description, and fills it in automatically with an
 * AI-written description once title, area and venue are all entered.
 *
 * - Never overwrites text the user typed themselves.
 * - Replaces an AI description the user has not edited when the title or
 *   location changes.
 * - Does not repeat a request for the same title and location.
 */
export function useAutoDescription() {
  const [description, setDescription] = useState("");
  const [aiStatus, setAiStatus] = useState<AiStatus>("idle");

  const descriptionRef = useRef("");
  const lastAiText = useRef<string | null>(null);
  const lastKey = useRef<string | null>(null);
  const cache = useRef(new Map<string, string>());
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), []);

  // The user typed in the description box themselves.
  const onDescriptionChange = useCallback((text: string) => {
    descriptionRef.current = text;
    setDescription(text);
    // Typing makes the text the user's own; stop any pending suggestion.
    if (text !== lastAiText.current && inFlight.current) {
      inFlight.current.abort();
      inFlight.current = null;
      lastKey.current = null; // allow asking again later if they clear it
      setAiStatus("idle");
    }
  }, []);

  const suggest = useCallback(async ({ title, area, venue }: Fields) => {
    const setText = (text: string) => {
      descriptionRef.current = text;
      setDescription(text);
    };
    const hasUserText = () => {
      const current = descriptionRef.current.trim();
      return current !== "" && current !== lastAiText.current;
    };

    const t = title.trim();
    const a = area.trim();
    const v = venue.trim();

    // Wait until title and location are all entered.
    if (!t || !a || !v) return;
    if ([t, a, v].some((s) => s.length > MAX_FIELD_LENGTH)) return;

    // Never overwrite a description the user wrote or edited.
    if (hasUserText()) return;

    // Same title and location as last time: nothing new to ask.
    const key = [t, a, v].map((s) => s.toLowerCase()).join("\u0000");
    if (key === lastKey.current) return;
    lastKey.current = key;

    const cached = cache.current.get(key);
    if (cached) {
      inFlight.current?.abort();
      lastAiText.current = cached;
      setText(cached);
      setAiStatus("idle");
      return;
    }

    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setAiStatus("thinking");

    const { data, error } = await supabase.functions.invoke<{
      description?: string;
    }>(FUNCTION_NAME, {
      body: { title: t, area: a, venue: v },
      signal: controller.signal,
      timeout: REQUEST_TIMEOUT_MS,
    });

    // A newer request, or the user's own typing, has taken over.
    if (controller.signal.aborted || inFlight.current !== controller) return;
    inFlight.current = null;

    const text = data?.description?.trim();
    if (error || !text) {
      setAiStatus("failed");
      return;
    }

    cache.current.set(key, text);
    if (hasUserText()) {
      // The user started writing while we waited: keep their text.
      setAiStatus("idle");
      return;
    }
    lastAiText.current = text;
    setText(text);
    setAiStatus("idle");
  }, []);

  return { description, onDescriptionChange, suggest, aiStatus };
}

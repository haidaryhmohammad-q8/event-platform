"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  supabase,
  BANNER_BUCKET,
  BANNER_TYPES,
  MAX_BANNER_BYTES,
} from "@/lib/supabase";
import { useAutoDescription } from "./use-auto-description";

type Status = "idle" | "uploading" | "saving";

const TYPE_ERROR = "Please choose a JPG, PNG, WebP or GIF image.";
const SIZE_ERROR = "Image must be 5 MB or smaller.";

// Returns a friendly error message, or null if the file is acceptable.
function checkBanner(file: File): string | null {
  if (!(file.type in BANNER_TYPES)) return TYPE_ERROR;
  if (file.size > MAX_BANNER_BYTES) return SIZE_ERROR;
  return null;
}

export function CreateEventForm() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isFree, setIsFree] = useState<boolean | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const { description, onDescriptionChange, suggest, aiStatus } =
    useAutoDescription();

  const busy = status !== "idle";

  // When the user leaves the title, area or venue field, ask for a
  // description if all three are filled in (the hook decides whether to ask).
  function onLocationBlur() {
    const form = formRef.current;
    if (!form) return;
    const value = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
    void suggest({
      title: value("title"),
      area: value("area"),
      venue: value("venue"),
    });
  }

  function onFileChange(file: File | undefined) {
    setFileError(file ? checkBanner(file) : null);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const banner = form.get("banner");
    const file = banner instanceof File && banner.size > 0 ? banner : null;

    // The browser accepts "   " for required fields; the database does not.
    if (["title", "category", "area", "venue"].some((f) => !text(f))) {
      setError("Please fill in all required fields.");
      return;
    }

    if (file) {
      const problem = checkBanner(file);
      if (problem) {
        setFileError(problem);
        return;
      }
    }

    let bannerUrl: string | null = null;

    // 1. Upload the image (optional). A random name means files never clash.
    if (file) {
      setStatus("uploading");
      const path = `${crypto.randomUUID()}.${BANNER_TYPES[file.type]}`;
      const { error: uploadError } = await supabase.storage
        .from(BANNER_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false });

      if (uploadError) {
        setStatus("idle");
        setError(uploadErrorMessage(uploadError));
        return;
      }
      bannerUrl = supabase.storage.from(BANNER_BUCKET).getPublicUrl(path)
        .data.publicUrl;
    }

    // 2. Create the event.
    setStatus("saving");
    const free = text("is_free") === "true";
    const { error: insertError } = await supabase.from("events").insert({
      title: text("title"),
      description: description.trim() || null,
      category: text("category"),
      area: text("area"),
      venue: text("venue"),
      event_date: text("event_date"),
      start_time: text("start_time"),
      end_time: text("end_time") || null,
      is_free: free,
      ticket_price: free ? 0 : Number(text("ticket_price")),
      banner_url: bannerUrl,
    });

    if (insertError) {
      setStatus("idle");
      setError(
        "We couldn't save your event. Please check the details and try again.",
      );
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-5">
      <Field label="Title" name="title" required onBlur={onLocationBlur} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category" name="category" required placeholder="e.g. Music" />
        <Field
          label="Area"
          name="area"
          required
          placeholder="e.g. Salmiya"
          onBlur={onLocationBlur}
        />
      </div>

      <Field label="Venue" name="venue" required onBlur={onLocationBlur} />

      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="description" className={labelClass}>
            Description{" "}
            <span className="font-normal text-zinc-500">(optional)</span>
          </label>
          {aiStatus === "thinking" && (
            <span
              role="status"
              className="flex items-center gap-1.5 text-xs text-zinc-500"
            >
              <span aria-hidden className="animate-pulse text-base">
                🤔
              </span>
              Writing a description…
            </span>
          )}
        </div>
        <textarea
          id="description"
          name="description"
          rows={3}
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder="A short description is suggested after you enter the title, area and venue."
          className={inputClass}
        />
        {aiStatus === "failed" && (
          <p role="status" className="mt-1 text-xs text-zinc-500">
            Couldn&apos;t suggest a description. You can write your own.
          </p>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Date" name="event_date" type="date" required />
        <Field label="Start time" name="start_time" type="time" required />
        <Field label="End time" name="end_time" type="time" />
      </div>

      <fieldset>
        <legend className={labelClass}>
          Ticket <span className="text-red-600">*</span>
        </legend>
        <div className="mt-2 flex gap-6">
          <label className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
            <input
              type="radio"
              name="is_free"
              value="true"
              required
              onChange={() => setIsFree(true)}
            />
            Free
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
            <input
              type="radio"
              name="is_free"
              value="false"
              required
              onChange={() => setIsFree(false)}
            />
            Paid
          </label>
        </div>
      </fieldset>

      {isFree === false && (
        <Field
          label="Ticket price (KWD)"
          name="ticket_price"
          type="number"
          required
          min="0.001"
          max="9999999.999"
          step="0.001"
          placeholder="e.g. 15.000"
        />
      )}

      <div>
        <label htmlFor="banner" className={labelClass}>
          Banner image <span className="font-normal text-zinc-500">(optional)</span>
        </label>
        <input
          id="banner"
          name="banner"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => onFileChange(e.target.files?.[0])}
          aria-describedby="banner-help"
          className="mt-1.5 block w-full text-sm text-zinc-700 file:mr-3 file:rounded-full file:border-0 file:bg-zinc-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-zinc-800 hover:file:bg-zinc-200 dark:text-zinc-300 dark:file:bg-zinc-800 dark:file:text-zinc-200"
        />
        <p id="banner-help" className="mt-1 text-xs text-zinc-500">
          JPG, PNG, WebP or GIF, up to 5 MB.
        </p>
        {fileError && (
          <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
            {fileError}
          </p>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || fileError !== null}
        className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        {busy && (
          <span
            aria-hidden
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        )}
        {status === "uploading"
          ? "Uploading image…"
          : status === "saving"
            ? "Creating event…"
            : "Create event"}
      </button>
    </form>
  );
}

function uploadErrorMessage(err: { message?: string; statusCode?: string }) {
  const code = String(err.statusCode ?? "");
  const msg = (err.message ?? "").toLowerCase();
  if (code === "413" || msg.includes("exceeded") || msg.includes("too large")) {
    return SIZE_ERROR;
  }
  if (code === "415" || msg.includes("mime")) return TYPE_ERROR;
  return "We couldn't upload your image. Please try again.";
}

const labelClass =
  "block text-sm font-medium text-zinc-800 dark:text-zinc-200";
const inputClass =
  "mt-1.5 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-zinc-800";

function Field({
  label,
  name,
  textarea,
  required,
  ...props
}: {
  label: string;
  name: string;
  textarea?: boolean;
  required?: boolean;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className={labelClass}>
        {label} {required && <span className="text-red-600">*</span>}
      </label>
      {textarea ? (
        <textarea id={name} name={name} rows={3} className={inputClass} />
      ) : (
        <input
          id={name}
          name={name}
          required={required}
          className={inputClass}
          {...props}
        />
      )}
    </div>
  );
}

"use client";

import { CameraIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_PHOTOS_PER_ANSWER, type AnswerPhotoView } from "@/lib/images/answer-photo-view";
import { shrinkIfLarge } from "@/lib/images/shrink-in-browser";

/**
 * Written answers: the student writes on paper, takes a photo of each page (phone camera or a
 * file) and uploads it here. Photos are stored on the server at once (not in the autosave
 * batch), so they survive a reload; they can be removed until the attempt ends.
 */
export function AnswerPhotoUpload({
  attemptId,
  answerId,
  photos,
  onPhotosChange,
}: {
  attemptId: string;
  answerId: string;
  photos: AnswerPhotoView[];
  onPhotosChange: (photos: AnswerPhotoView[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  // "upload" while uploading, or the id of the photo being removed.
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(answerId)}/photos`;
  const full = photos.length >= MAX_PHOTOS_PER_ANSWER;

  const upload = async (files: File[]) => {
    setError(null);
    setBusy("upload");
    let current = photos;
    try {
      for (const file of files.slice(0, MAX_PHOTOS_PER_ANSWER - current.length)) {
        const body = new FormData();
        body.append("file", await shrinkIfLarge(file), file.name || "page.jpg");
        const response = await fetch(base, { method: "POST", body });
        const json = (await response.json().catch(() => null)) as {
          photo?: AnswerPhotoView;
          error?: string;
        } | null;
        if (!response.ok || !json?.photo) {
          setError(json?.error ?? "The photo could not be uploaded. Please try again.");
          break;
        }
        current = [...current, json.photo];
        onPhotosChange(current);
      }
    } catch {
      setError("The photo could not be uploaded. Check your connection and try again.");
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async (photo: AnswerPhotoView) => {
    setError(null);
    setBusy(photo.id);
    try {
      const response = await fetch(`${base}/${encodeURIComponent(photo.id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(json?.error ?? "The photo could not be removed. Please try again.");
        return;
      }
      onPhotosChange(photos.filter((p) => p.id !== photo.id));
    } catch {
      setError("The photo could not be removed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-label="Photos of your written answer" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          aria-label="Take or choose photos of your written answer"
          aria-describedby={hintId}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length > 0) void upload(files);
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy !== null || full}
          onClick={() => inputRef.current?.click()}
        >
          {busy === "upload" ? (
            <Loader2Icon className="animate-spin" aria-hidden />
          ) : (
            <CameraIcon aria-hidden />
          )}
          {busy === "upload" ? "Uploading…" : "Add photo of your paper"}
        </Button>
        <p id={hintId} className="text-xs text-muted-foreground">
          Wrote on paper? Take a clear photo of each page (up to {MAX_PHOTOS_PER_ANSWER}).
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {photos.length > 0 ? (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className="flex flex-col gap-1.5">
              <a
                href={photo.src}
                target="_blank"
                rel="noreferrer"
                className="block overflow-hidden rounded-lg border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <Image
                  src={photo.src}
                  alt={`Page ${index + 1} of your written answer`}
                  width={photo.width}
                  height={photo.height}
                  unoptimized
                  className="block aspect-[3/4] h-auto w-full object-cover"
                />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy !== null}
                onClick={() => void remove(photo)}
                aria-label={`Remove page ${index + 1}`}
              >
                {busy === photo.id ? (
                  <Loader2Icon className="animate-spin" aria-hidden />
                ) : (
                  <Trash2Icon aria-hidden />
                )}
                Remove
              </Button>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {photos.length === 0
          ? "No photos added."
          : `${photos.length} photo${photos.length === 1 ? "" : "s"} added.`}
      </p>
    </section>
  );
}

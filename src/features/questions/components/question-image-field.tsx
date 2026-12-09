"use client";

import { ImagePlusIcon, Loader2Icon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { questionImageSrc } from "@/lib/images/question-image-view";
import { QUESTION_LIMITS } from "@/lib/questions/constants";

/** Photos above this size or side are shrunk in the browser first (faster upload, under 4 MB). */
const SHRINK_ABOVE_BYTES = 3 * 1024 * 1024;
const MAX_SIDE = 2400;

/**
 * Downscales big photos to at most 2400 px JPEG before upload. Orientation from the camera is
 * applied by the browser while decoding. If the browser cannot decode the file, it is sent as
 * it is and the server explains what is wrong.
 */
async function shrinkIfLarge(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= SHRINK_ABOVE_BYTES) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#ffffff"; // transparent areas become white, not black, in a JPEG
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

/** Picture for a question: upload, preview, replace or remove, plus its required description. */
export function QuestionImageField({
  imageId,
  onImageChange,
  altRegistration,
  altError,
}: {
  imageId: string;
  onImageChange: (imageId: string) => void;
  altRegistration: UseFormRegisterReturn;
  altError?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = () => inputRef.current?.click();

  const upload = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", await shrinkIfLarge(file), file.name || "picture");
      const response = await fetch("/api/question-images", { method: "POST", body });
      const json: unknown = await response.json().catch(() => null);
      const data = (json ?? {}) as { ok?: boolean; id?: string; error?: string };
      if (!response.ok || !data.ok || !data.id) {
        setError(data.error ?? "The picture could not be uploaded. Please try again.");
        return;
      }
      onImageChange(data.id);
    } catch {
      setError("The picture could not be uploaded. Check your connection and try again.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <FieldSet>
      <FieldLegend variant="label">
        Picture <span className="font-normal text-muted-foreground">(optional)</span>
      </FieldLegend>
      <input
        ref={inputRef}
        id={fileInputId}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Choose a picture for the question"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />

      {imageId ? (
        <div className="flex flex-col gap-3">
          <Image
            src={questionImageSrc(imageId)}
            alt="Picture attached to this question"
            width={800}
            height={600}
            unoptimized
            loading="eager"
            className="h-auto max-h-64 w-auto max-w-full rounded-lg border bg-card object-contain"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={choose} disabled={uploading}>
              <RefreshCwIcon aria-hidden /> Replace picture
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onImageChange("")}
              disabled={uploading}
            >
              <Trash2Icon aria-hidden /> Remove picture
            </Button>
          </div>
          <Field data-invalid={altError ? true : undefined}>
            <FieldLabel htmlFor="imageAlt">Describe the picture</FieldLabel>
            <Input
              id="imageAlt"
              maxLength={QUESTION_LIMITS.imageAltMax}
              aria-invalid={altError ? true : undefined}
              placeholder="e.g. Circuit with two resistors in series and a 12 V battery"
              {...altRegistration}
            />
            <FieldDescription>
              Read aloud to students who use a screen reader, so they get the same question.
            </FieldDescription>
            {altError ? <FieldError>{altError}</FieldError> : null}
          </Field>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed p-4">
          <Button type="button" variant="outline" onClick={choose} disabled={uploading}>
            <ImagePlusIcon aria-hidden /> Add a picture
          </Button>
          <p className="text-sm text-muted-foreground">
            A diagram, graph or photo shown under the question. JPG, PNG or WebP; phone photos are
            shrunk automatically.
          </p>
        </div>
      )}

      {uploading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" aria-hidden /> Uploading the picture…
        </p>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </FieldSet>
  );
}

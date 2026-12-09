"use client";

import { ZoomInIcon } from "lucide-react";
import Image from "next/image";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { QuestionImageView } from "@/lib/images/question-image-view";
import { cn } from "@/lib/utils";

/**
 * A question's picture: fitted under the question text, and opened full size on click (small
 * diagrams on a phone). The file comes from the access-checked route, so it is not optimised
 * by Next.js; uploads are already re-encoded to at most 1600 px WebP.
 */
export function QuestionImage({
  image,
  className,
  eager = false,
}: {
  image: QuestionImageView;
  className?: string;
  /** Load at once (the exam screen shows one question); lists keep the lazy default. */
  eager?: boolean;
}) {
  return (
    <Dialog>
      <figure className={cn("w-fit max-w-full", className)}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="group relative block max-w-full cursor-zoom-in overflow-hidden rounded-lg border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            aria-label={`Enlarge picture: ${image.alt}`}
          >
            <Image
              src={image.src}
              alt={image.alt}
              width={image.width}
              height={image.height}
              unoptimized
              loading={eager ? "eager" : "lazy"}
              className="block h-auto max-h-[26rem] w-auto max-w-full object-contain"
            />
            <span
              aria-hidden
              className="absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-md bg-background/90 text-foreground opacity-80 shadow-sm group-hover:opacity-100"
            >
              <ZoomInIcon className="size-4" />
            </span>
          </button>
        </DialogTrigger>
      </figure>
      <DialogContent className="max-h-[92dvh] w-auto max-w-[min(96vw,1600px)] overflow-auto p-3 sm:max-w-[min(96vw,1600px)]">
        <DialogTitle className="sr-only">Picture: {image.alt}</DialogTitle>
        <Image
          src={image.src}
          alt={image.alt}
          width={image.width}
          height={image.height}
          unoptimized
          className="h-auto max-h-[85dvh] w-auto max-w-full object-contain"
        />
      </DialogContent>
    </Dialog>
  );
}

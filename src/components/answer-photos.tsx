import { QuestionImage } from "@/components/question-image";
import type { AnswerPhotoView } from "@/lib/images/answer-photo-view";

/**
 * Photos of a student's handwritten pages on result and grading pages, each enlargeable
 * (handwriting must be readable). Loaded through the access-checked route.
 */
export function AnswerPhotos({
  photos,
  owner,
}: {
  photos: readonly AnswerPhotoView[];
  /** "your" for the student, "the student's" for teachers. */
  owner: "your" | "the student's";
}) {
  if (photos.length === 0) return null;
  return (
    <ol className="mt-2 flex flex-wrap gap-3" aria-label={`Photos of ${owner} written answer`}>
      {photos.map((photo, index) => (
        <li key={photo.id}>
          <QuestionImage
            image={{
              src: photo.src,
              alt: `Page ${index + 1} of ${owner} written answer`,
              width: photo.width,
              height: photo.height,
            }}
            className="[&_img]:max-h-72"
          />
        </li>
      ))}
    </ol>
  );
}

/**
 * How a question picture is described to the page (browser-safe: no image library here).
 * `src` is the access-checked route, never a direct storage location.
 */
export type QuestionImageView = { src: string; alt: string; width: number; height: number };

export function questionImageSrc(imageId: string): string {
  return `/api/question-images/${encodeURIComponent(imageId)}`;
}

export function toQuestionImageView(
  image: { id: string; alt: string; width: number; height: number } | null,
): QuestionImageView | null {
  return image
    ? { src: questionImageSrc(image.id), alt: image.alt, width: image.width, height: image.height }
    : null;
}
